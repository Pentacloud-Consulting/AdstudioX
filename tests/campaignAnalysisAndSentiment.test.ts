import { describe, expect, it, vi } from "vitest";
import {
  CampaignAnalysisServiceError,
  aggregateKpis,
  aggregateSentiment,
  buildAggregatedExportPayload,
  exportCampaignAnalysis,
  fetchFacebookCampaignData,
  fetchInstagramCampaignData,
  resolveCampaignUtcBounds,
  type CampaignAnalysis,
  type FetchedPostItem,
} from "@/Backend/Campaigns/Campaign Analysis";
import {
  classifyComments,
  redactCommentText,
} from "@/Backend/Campaigns/Sentiment";
import { MetaApiError } from "@/Backend/Meta/graphClient";
import { StorageError } from "@/Backend/Storage/core";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

describe("Campaign Sentiment & Analysis Backend", () => {
  it("redacts usernames, @mentions, emails, phone numbers, and URLs before classification", async () => {
    const raw =
      "Hey @rahul_99 contact me at test.user@gmail.com or +91 98765 43210 visit https://scam.example.com mast video hai 🔥";
    const redacted = redactCommentText(raw);

    expect(redacted).not.toContain("@rahul_99");
    expect(redacted).not.toContain("test.user@gmail.com");
    expect(redacted).not.toContain("98765");
    expect(redacted).not.toContain("https://");
    expect(redacted).toContain("mast video hai");

    const { classified } = await classifyComments([
      { id: "c1", postId: "p1", text: raw, publishedAt: "2026-12-16T10:00:00Z" },
      {
        id: "c2",
        postId: "p1",
        text: "@user bekar aur bakwas service 😡",
        publishedAt: "2026-12-16T11:00:00Z",
      },
    ]);

    expect(classified[0].label).toBe("positive");
    expect(classified[0].redactedText).not.toContain("@rahul_99");
    expect(classified[1].label).toBe("negative");
    expect(classified[1].redactedText).not.toContain("@user");
  });

  it("computes KPIs with null engagementRate when reach is null and exact formula when reach exists", () => {
    const postsNoReach: FetchedPostItem[] = [
      {
        id: "p1",
        type: "reel",
        permalink: null,
        publishedAt: "2026-12-16T10:00:00Z",
        captionPreview: "Hello",
        metrics: {
          reach: null,
          likes: 100,
          comments: 20,
          shares: null,
          saves: 10,
          views: 500,
        },
      },
    ];
    const kpisNull = aggregateKpis(postsNoReach);
    expect(kpisNull.reach).toBeNull();
    expect(kpisNull.engagementRate).toBeNull();
    expect(kpisNull.shares).toBeNull();
    expect(kpisNull.likes).toBe(100);

    const postsWithReach: FetchedPostItem[] = [
      {
        ...postsNoReach[0],
        metrics: {
          reach: 1000,
          likes: 100,
          comments: 20,
          shares: 30,
          saves: 50,
          views: 1500,
        },
      },
    ];
    const kpisValid = aggregateKpis(postsWithReach);
    expect(kpisValid.reach).toBe(1000);
    // (100 + 20 + 30 + 50) / 1000 = 0.2
    expect(kpisValid.engagementRate).toBe(0.2);
  });

  it("aggregates sentiment totals, byDay, perPost, and truncates top snippets to 160 chars", () => {
    const longText = "Amazing ".repeat(30);
    const { summary, perPost } = aggregateSentiment(
      [
        {
          id: "1",
          postId: "p1",
          redactedText: longText,
          label: "positive",
          score: 0.9,
          publishedAt: "2026-12-16T08:00:00Z",
        },
        {
          id: "2",
          postId: "p1",
          redactedText: "Terrible quality",
          label: "negative",
          score: -0.8,
          publishedAt: "2026-12-15T08:00:00Z",
        },
      ],
      "rule-based"
    );

    expect(summary.total).toBe(2);
    expect(summary.positive).toBe(1);
    expect(summary.negative).toBe(1);
    expect(summary.byDay).toHaveLength(2);
    expect(summary.topPositive[0].text.length).toBeLessThanOrEqual(160);
    expect(perPost.get("p1")).toEqual({ positive: 1, neutral: 0, negative: 1 });
  });

  it("resolves deterministic UTC date bounds from 00:00:00.000Z to 23:59:59.999Z", () => {
    const bounds = resolveCampaignUtcBounds("2026-12-16", "2026-12-17");
    expect(bounds.fromIso).toBe("2026-12-16T00:00:00.000Z");
    expect(bounds.toIso).toBe("2026-12-17T23:59:59.999Z");
  });

  it("paginates Instagram media inside window, collects comments, and maps Meta permission errors", async () => {
    const bounds = resolveCampaignUtcBounds("2026-12-16", "2026-12-17");

    const mockGraphFetch = vi.fn(async (path: string) => {
      if (path === "/ig_1/media") {
        return {
          data: [
            {
              id: "m_in",
              caption: "Launch reel",
              media_type: "VIDEO",
              media_product_type: "REELS",
              permalink: "https://instagram.com/reel/1",
              timestamp: "2026-12-16T12:00:00+0000",
              like_count: 50,
              comments_count: 2,
            },
            {
              id: "m_old",
              caption: "Old post",
              media_type: "IMAGE",
              timestamp: "2026-11-01T12:00:00+0000",
              like_count: 10,
              comments_count: 0,
            },
          ],
          paging: { next: "https://graph.facebook.com/v27.0/page2" },
        };
      }
      if (path === "https://graph.facebook.com/v27.0/page2") {
        return {
          data: [
            {
              id: "m_older",
              timestamp: "2026-10-01T00:00:00+0000",
            },
          ],
        };
      }
      if (path === "/m_in/insights") {
        return {
          data: [
            { name: "reach", values: [{ value: 400 }] },
            { name: "views", values: [{ value: 900 }] },
            { name: "saved", values: [{ value: 12 }] },
          ],
        };
      }
      if (path === "/m_in/comments") {
        return {
          data: [
            { id: "c1", text: "Great reel 🔥", timestamp: "2026-12-16T13:00:00Z" },
          ],
        };
      }
      return { data: [] };
    });

    const res = await fetchInstagramCampaignData({
      igAccountId: "ig_1",
      host: "facebook",
      accessToken: "tok",
      fromMs: bounds.fromMs,
      toMs: bounds.toMs,
      graphFetch: mockGraphFetch as unknown as typeof import("@/Backend/Meta/graphClient").metaGraphFetch,
    });

    expect(res.posts).toHaveLength(1);
    expect(res.posts[0].id).toBe("m_in");
    expect(res.posts[0].metrics.reach).toBe(400);
    expect(res.posts[0].metrics.shares).toBeNull();
    expect(res.comments).toHaveLength(1);

    // Permission error mapping check
    const permGraphFetch = vi.fn(async () => {
      throw new MetaApiError(
        403,
        { code: 10, message: "Requires instagram_manage_comments" },
        "Forbidden"
      );
    });

    await expect(
      fetchFacebookCampaignData({
        pageId: "fb_1",
        accessToken: "tok",
        fromMs: bounds.fromMs,
        toMs: bounds.toMs,
        graphFetch: permGraphFetch as unknown as typeof import("@/Backend/Meta/graphClient").metaGraphFetch,
      })
    ).rejects.toMatchObject({
      code: "missing_permission",
    });
  });

  it("exports aggregated payloads without comment text and maps NO_CONNECTOR to no_connection", async () => {
    const sampleAnalysis: CampaignAnalysis = {
      campaign: {
        id: "camp-1",
        name: "Zuhib IG",
        channel: "instagram",
        type: "organic",
        status: "active",
        startDate: "2026-12-16",
        endDate: "2026-12-17",
        accountName: "@pihu.piyu_",
      },
      range: { from: "2026-12-16", to: "2026-12-17" },
      fetchedAt: "2026-12-16T14:00:00.000Z",
      truncated: false,
      capabilities: { organic: true, paid: false },
      kpis: {
        reach: 500,
        impressions: 900,
        likes: 40,
        comments: 5,
        shares: 3,
        saves: 7,
        engagementRate: 0.11,
        postsCount: 1,
      },
      posts: [],
      sentiment: {
        positive: 4,
        neutral: 1,
        negative: 0,
        total: 5,
        byDay: [{ date: "2026-12-16", positive: 4, neutral: 1, negative: 0 }],
        topPositive: [{ text: "SECRET COMMENT TEXT", postId: "p1" }],
        topNegative: [],
        engine: "rule-based",
      },
    };

    const sentimentPayload = buildAggregatedExportPayload(
      sampleAnalysis,
      "sentiment"
    );
    expect(JSON.stringify(sentimentPayload)).not.toContain(
      "SECRET COMMENT TEXT"
    );

    const writes: Array<{ kind: string; id?: string }> = [];
    const okRes = await exportCampaignAnalysis({
      workspaceId: "ws-1",
      storageOrgId: "org-1",
      campaignId: "camp-1",
      kinds: ["sentiment", "report"],
      analysisOverride: sampleAnalysis,
      writer: {
        write: async (_ws, kind, _payload, meta) => {
          writes.push({ kind, id: meta?.id });
          return {
            ok: true,
            provider: "mongodb",
            kind,
            id: meta?.id ?? "id",
            attempts: 1,
            latencyMs: 12,
          };
        },
      },
    });

    expect(okRes).toEqual({ ok: true, provider: "mongodb", writtenCount: 2 });
    expect(writes[0].id).toBe("camp-1_2026-12-16_2026-12-17");

    await expect(
      exportCampaignAnalysis({
        workspaceId: "ws-1",
        storageOrgId: "org-1",
        campaignId: "camp-1",
        kinds: ["sentiment"],
        analysisOverride: sampleAnalysis,
        writer: {
          write: async () => {
            throw new StorageError({
              code: "NO_CONNECTOR",
              message: "No storage connected",
            });
          },
        },
      })
    ).rejects.toBeInstanceOf(CampaignAnalysisServiceError);
  });

  it("enforces authentication on GET /api/campaigns/[id]/analysis and GET /api/campaigns/sentiments", async () => {
    const analysisRoute = await import(
      "@/app/api/campaigns/[id]/analysis/route"
    );
    const sentimentsRoute = await import(
      "@/app/api/campaigns/sentiments/route"
    );

    const res1 = await analysisRoute.GET(
      new Request("http://localhost/api/campaigns/c1/analysis"),
      { params: Promise.resolve({ id: "c1" }) }
    );
    expect(res1.status).toBe(401);
    const body1 = (await res1.json()) as {
      ok: boolean;
      error?: { code: string };
    };
    expect(body1.ok).toBe(false);
    expect(body1.error?.code).toBe("unauthorized");

    const res2 = await sentimentsRoute.GET(
      new Request("http://localhost/api/campaigns/sentiments")
    );
    expect(res2.status).toBe(401);
  });
});

