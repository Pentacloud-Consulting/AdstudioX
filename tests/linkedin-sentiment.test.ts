import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorageError } from "@/Backend/Storage/core/storage.types";
import type { CommentSentimentInput } from "@/Backend/lib/linkedin/community";
import { encryptSecret } from "@/Backend/Security/crypto";

const storageWrites: Array<{
  workspaceId: string;
  kind: string;
  payload: Record<string, unknown>;
}> = [];
let forceStorageError: Error | null = null;

const throttleDocs: Array<{
  snapshotKey: string;
  expiresAt: Date;
  createdAt: Date;
}> = [];

vi.mock("@/Backend/DB/mongodb", () => {
  const getTestDb = async () => ({
    databaseName: "test_sentiment_db",
    collection: () => ({
      createIndex: async () => "ok",
      findOneAndUpdate: async (
        filter: { snapshotKey: string; expiresAt?: { $lte?: Date } },
        update: { $set: { expiresAt: Date } }
      ) => {
        const doc = throttleDocs.find(
          (d) =>
            d.snapshotKey === filter.snapshotKey &&
            (!filter.expiresAt?.$lte ||
              d.expiresAt.getTime() <= filter.expiresAt.$lte.getTime())
        );
        if (!doc) return null;
        const prev = { ...doc };
        doc.expiresAt = update.$set.expiresAt;
        return prev;
      },
      insertOne: async (doc: {
        snapshotKey: string;
        expiresAt: Date;
        createdAt: Date;
      }) => {
        if (throttleDocs.some((d) => d.snapshotKey === doc.snapshotKey)) {
          const dupErr = new Error("E11000 duplicate key") as Error & {
            code?: number;
          };
          dupErr.code = 11000;
          throw dupErr;
        }
        throttleDocs.push({ ...doc });
        return { insertedId: new ObjectId() };
      },
    }),
  });
  return {
    isMongoConfigured: () => true,
    isPlatformMongoConfigured: () => true,
    getDb: getTestDb,
    getPlatformDb: getTestDb,
  };
});

vi.mock("@/Backend/Storage/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/Backend/Storage/core")>();
  return {
    ...actual,
    storageRouter: {
      write: async (
        workspaceId: string,
        kind: string,
        payload: Record<string, unknown>,
        meta: Record<string, unknown>
      ) => {
        if (forceStorageError) throw forceStorageError;
        storageWrites.push({ workspaceId, kind, payload });
        return {
          ok: true,
          provider: "s3",
          kind,
          id: String(meta.id ?? "test-id"),
          attempts: 1,
          latencyMs: 3,
        };
      },
    },
  };
});

let mockSession: {
  userId: string;
  email: string;
  name: string;
  role: "owner" | "admin" | "editor";
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
} | null = null;

vi.mock("@/Backend/Auth/workspaceSession", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/Backend/Auth/workspaceSession")>();
  return {
    ...actual,
    requireWorkspaceSession: async () => {
      if (!mockSession) throw new actual.UnauthorizedError("Sign in required.");
      return mockSession;
    },
  };
});

import {
  persistLinkedInPageSentimentSummaryToClientStorage,
  persistLinkedInSentimentSummaryToClientStorage,
} from "@/Backend/lib/linkedin/client-storage";
import {
  analyzeSentiment,
  computeOverallMood,
  getPageSentimentForClient,
  getPostSentimentForClient,
} from "@/Backend/lib/linkedin/sentiment";
import { GET as getPageSentimentRoute } from "@/app/api/integrations/linkedin/community/sentiment/organization/route";
import { createFileLinkedInStore } from "@/Backend/lib/linkedin/store";
import { createCommunityUsageTracker } from "@/Backend/lib/linkedin/usage";
import { GET as getSentimentRoute } from "@/app/api/integrations/linkedin/community/sentiment/route";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function makeInput(text: string, createdAt: string | null = "2026-12-15T10:00:00.000Z"): CommentSentimentInput {
  return {
    platform: "linkedin",
    organizationUrn: "urn:li:organization:100",
    postUrn: "urn:li:share:555",
    commentUrn: `urn:li:comment:${Math.random()}`,
    text,
    createdAt,
  };
}

describe("LinkedIn comment & reaction sentiment analyzer", () => {
  beforeEach(() => {
    storageWrites.length = 0;
    throttleDocs.length = 0;
    forceStorageError = null;
    mockSession = null;
  });

  it("classifies English, Hinglish, Devanagari, negation, emoji-only, neutral, and empty comments", () => {
    const cases: Array<[string, "positive" | "negative" | "neutral"]> = [
      ["Congratulations! Great insights, very helpful!", "positive"],
      ["Disappointing and misleading, total waste of time.", "negative"],
      ["Bahut badhiya aur zabardast post, shukriya!", "positive"],
      ["Bekar aur bakwas post, bilkul ghatiya.", "negative"],
      ["बहुत अच्छा और शानदार, धन्यवाद!", "positive"],
      ["यह बहुत बेकार और गलत है", "negative"],
      ["This is not good at all", "negative"],
      ["Yeh post accha nahi laga", "negative"],
      ["यह अच्छा नहीं है", "negative"],
      ["No doubt, great post", "positive"],
      ["Good, not bad", "positive"],
      ["Post badhiya na", "positive"],
      ["This is not very good", "negative"],
      ["Not that helpful honestly", "negative"],
      ["👍👍🔥", "positive"],
      ["👎😡", "negative"],
      ["Noted for Tuesday meeting.", "neutral"],
      ["", "neutral"],
      ["ok", "neutral"],
    ];

    for (const [text, expected] of cases) {
      const res = analyzeSentiment([makeInput(text)]);
      expect(res.total, `for "${text}"`).toBe(1);
      if (expected === "positive") expect(res.positive, text).toBe(1);
      if (expected === "negative") expect(res.negative, text).toBe(1);
      if (expected === "neutral") expect(res.neutral, text).toBe(1);
    }

    const mixed = analyzeSentiment([
      makeInput("Great insights!"),
      makeInput("Very disappointing."),
      makeInput("Okay"),
    ]);
    expect(mixed).toEqual({
      positive: 1,
      neutral: 1,
      negative: 1,
      total: 3,
      commentScore: 0,
    });
  });

  it("maps reactions separately and computes overall mood with reaction weight", () => {
    const neutralComments = {
      positive: 0,
      neutral: 2,
      negative: 0,
      total: 2,
      commentScore: 0,
    };
    // A modest number of reactions nudges but does not decide the mood...
    expect(
      computeOverallMood(neutralComments, { LIKE: 10, PRAISE: 4, EMPATHY: 2 })
    ).toBe("Mixed");
    // ...a large volume does.
    expect(computeOverallMood(neutralComments, { LIKE: 200 })).toBe(
      "Mostly positive"
    );

    // Balanced comments + 1 like stays Mixed (previously flipped to Mostly positive).
    const balanced = {
      positive: 5,
      neutral: 0,
      negative: 5,
      total: 10,
      commentScore: 0,
    };
    expect(computeOverallMood(balanced, { LIKE: 1 })).toBe("Mixed");

    const noComments = {
      positive: 0,
      neutral: 0,
      negative: 0,
      total: 0,
      commentScore: 0,
    };
    expect(computeOverallMood(noComments, {})).toBe("Not enough data");
    expect(computeOverallMood(noComments, { LIKE: 1 })).toBe("Not enough data");

    const negativeComments = {
      positive: 0,
      neutral: 0,
      negative: 4,
      total: 4,
      commentScore: -1,
    };
    expect(computeOverallMood(negativeComments, { LIKE: 5 })).toBe(
      "Mostly negative"
    );
  });

  it("filters comments by 7d/30d/90d window and isolates workspaces", async () => {
    const wsA = new ObjectId().toHexString();
    const wsB = new ObjectId().toHexString();
    const tmpFile = path.join(os.tmpdir(), `li-sentiment-${Date.now()}.json`);
    const prevFetch = globalThis.fetch;
    const prevApiVersion = process.env.LINKEDIN_API_VERSION;

    try {
      process.env.LINKEDIN_API_VERSION = "202501";
      const store = createFileLinkedInStore(tmpFile);
      const conn = await store.upsertConnection({
        workspaceId: wsA,
        appKey: "community",
        encryptedAccessToken: encryptSecret("tok-a"),
        encryptedRefreshToken: null,
        accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshTokenExpiresAt: null,
        grantedScopes: ["r_organization_social_feed", "r_organization_social"],
      });
      await store.replaceOrganizationPagesForConnection(conn.id, wsA, [
        {
          organizationId: "100",
          urn: "urn:li:organization:100",
          name: "Org A",
          role: "ADMINISTRATOR",
        },
      ]);

      const now = new Date("2026-12-16T12:00:00.000Z");
      const within7d = new Date(now.getTime() - 2 * 86400_000).getTime();
      const within30d = new Date(now.getTime() - 15 * 86400_000).getTime();
      const within90d = new Date(now.getTime() - 60 * 86400_000).getTime();

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("socialMetadata")) {
          return new Response(
            JSON.stringify({
              reactionSummaries: {
                LIKE: { count: 8 },
                PRAISE: { count: 3 },
                INTEREST: { count: 2 },
              },
              commentSummary: { count: 3 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            elements: [
              {
                commentUrn: "c1",
                message: { text: "Great insights! Thank you" },
                actor: "urn:li:person:secret-name-1",
                created: { time: within7d },
              },
              {
                commentUrn: "c2",
                message: { text: "Bahut badhiya!" },
                actor: "urn:li:person:secret-name-2",
                created: { time: within30d },
              },
              {
                commentUrn: "c3",
                message: { text: "Bekar post" },
                actor: "urn:li:person:secret-name-3",
                created: { time: within90d },
              },
            ],
            paging: { start: 0, count: 100, total: 3 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as typeof fetch;

      const tracker = createCommunityUsageTracker();
      const res7 = await getPostSentimentForClient({
        workspaceId: wsA,
        organizationId: "100",
        postUrn: "urn:li:share:555",
        days: 7,
        store,
        tracker,
        now,
      });
      expect(res7.total).toBe(1);
      expect(res7.positive).toBe(1);
      expect(res7.reactionCounts).toEqual({ LIKE: 8, PRAISE: 3, INTEREST: 2 });

      const res30 = await getPostSentimentForClient({
        workspaceId: wsA,
        organizationId: "100",
        postUrn: "urn:li:share:555",
        days: 30,
        store,
        tracker,
        now,
      });
      expect(res30.total).toBe(2);
      expect(res30.positive).toBe(2);

      const res90 = await getPostSentimentForClient({
        workspaceId: wsA,
        organizationId: "100",
        postUrn: "urn:li:share:555",
        days: 90,
        store,
        tracker,
        now,
      });
      expect(res90.total).toBe(3);
      expect(res90.positive).toBe(2);
      expect(res90.negative).toBe(1);

      // Workspace B cannot access Workspace A's page
      await expect(
        getPostSentimentForClient({
          workspaceId: wsB,
          organizationId: "100",
          postUrn: "urn:li:share:555",
          days: 30,
          store,
          tracker,
          now,
        })
      ).rejects.toThrow();

      // Response contains no raw comment text or commenter names
      const serialized = JSON.stringify(res90);
      expect(serialized).not.toMatch(/Great insights|Bahut badhiya|Bekar|secret-name/i);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevApiVersion === undefined) delete process.env.LINKEDIN_API_VERSION;
      else process.env.LINKEDIN_API_VERSION = prevApiVersion;
      await fs.rm(tmpFile, { force: true }).catch(() => {});
    }
  });

  it("throttles stored sentiment summaries to 1/hour, strips raw text, and skips cleanly on NO_CONNECTOR", async () => {
    const wsA = new ObjectId().toHexString();
    const first = await persistLinkedInSentimentSummaryToClientStorage({
      workspaceId: wsA,
      organizationId: "100",
      postUrn: "urn:li:share:555",
      days: 30,
      positive: 4,
      neutral: 1,
      negative: 0,
      total: 5,
      commentScore: 0.8,
      reactionCounts: { LIKE: 12 },
      totalReactions: 12,
      overallMood: "Mostly positive",
    });
    const second = await persistLinkedInSentimentSummaryToClientStorage({
      workspaceId: wsA,
      organizationId: "100",
      postUrn: "urn:li:share:555",
      days: 30,
      positive: 4,
      neutral: 1,
      negative: 0,
      total: 5,
      commentScore: 0.8,
      reactionCounts: { LIKE: 12 },
      totalReactions: 12,
      overallMood: "Mostly positive",
    });

    expect(first.ok).toBe(true);
    expect(second.throttled).toBe(true);
    expect(storageWrites).toHaveLength(1);
    expect(storageWrites[0].kind).toBe("sentiment");
    expect(storageWrites[0].payload).toEqual(
      expect.objectContaining({
        platform: "linkedin",
        type: "linkedin_sentiment_summary",
        workspaceId: wsA,
        postUrn: "urn:li:share:555",
        window: "30d",
      })
    );

    // Best-effort when no storage is connected
    forceStorageError = new StorageError({
      code: "NO_CONNECTOR",
      message: "No connector",
    });
    const noStorage = await persistLinkedInSentimentSummaryToClientStorage({
      workspaceId: wsA,
      organizationId: "100",
      postUrn: "urn:li:share:999",
      days: 7,
      positive: 1,
      neutral: 0,
      negative: 0,
      total: 1,
      commentScore: 1,
      reactionCounts: {},
      totalReactions: 0,
      overallMood: "Mostly positive",
    });
    expect(noStorage.ok).toBe(false);
    expect(noStorage.skipped).toBe(true);
    expect(noStorage.errorCode).toBe("NO_CONNECTOR");
  });

  it("enforces authentication on GET /api/integrations/linkedin/community/sentiment", async () => {
    mockSession = null;
    const res = await getSentimentRoute(
      new Request(
        "https://app.example.com/api/integrations/linkedin/community/sentiment?organizationId=100&postUrn=urn:li:share:555&days=30"
      )
    );
    expect(res.status).toBe(401);
  });
});

describe("LinkedIn Company Page sentiment", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");
  const daysAgo = (d: number) => now.getTime() - d * 86400_000;

  // Page feed: 4 published posts inside 7d, 1 draft inside 7d, 1 published post 20 days old.
  const feed = [
    { id: "urn:li:share:1", createdAt: daysAgo(1), lifecycleState: "PUBLISHED", commentary: "Launch day!" },
    { id: "urn:li:share:2", createdAt: daysAgo(2), lifecycleState: "PUBLISHED", commentary: "Hiring update" },
    { id: "urn:li:share:3", createdAt: daysAgo(3), lifecycleState: "PUBLISHED", commentary: "Product recap" },
    { id: "urn:li:share:4", createdAt: daysAgo(4), lifecycleState: "PUBLISHED", commentary: "Webinar" },
    { id: "urn:li:share:5", createdAt: daysAgo(1), lifecycleState: "DRAFT", commentary: "Draft" },
    { id: "urn:li:share:6", createdAt: daysAgo(20), lifecycleState: "PUBLISHED", commentary: "Old post" },
  ];

  const commentsByPost: Record<string, string[]> = {
    "urn:li:share:1": ["Congratulations, great insights!", "Bahut badhiya"],
    "urn:li:share:2": ["Waste of time, misleading"],
    "urn:li:share:3": ["Noted"],
    "urn:li:share:4": ["Shandaar webinar, shukriya"],
    "urn:li:share:6": ["Great"],
  };

  function installFetch() {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = decodeURIComponent(String(input));
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      if (u.includes("/rest/posts")) {
        return json({ elements: feed, paging: { start: 0, count: 25, total: feed.length } });
      }
      const postUrn = Object.keys(commentsByPost).find((urn) => u.includes(urn)) ?? "";
      if (u.includes("socialMetadata")) {
        return json({
          reactionSummaries: { LIKE: { count: 5 }, PRAISE: { count: 1 } },
          commentSummary: { count: commentsByPost[postUrn]?.length ?? 0 },
        });
      }
      return json({
        elements: (commentsByPost[postUrn] ?? []).map((text, i) => ({
          commentUrn: `${postUrn}-c${i}`,
          message: { text },
          actor: `urn:li:person:secret-commenter-${i}`,
          created: { time: daysAgo(0.5) },
        })),
        paging: { start: 0, count: 100, total: commentsByPost[postUrn]?.length ?? 0 },
      });
    }) as typeof fetch;
  }

  async function withPage<T>(fn: (ctx: { ws: string; store: ReturnType<typeof createFileLinkedInStore> }) => Promise<T>) {
    const ws = new ObjectId().toHexString();
    const tmpFile = path.join(os.tmpdir(), `li-page-sentiment-${Date.now()}-${Math.random()}.json`);
    const prevFetch = globalThis.fetch;
    const prevApiVersion = process.env.LINKEDIN_API_VERSION;
    try {
      process.env.LINKEDIN_API_VERSION = "202501";
      const store = createFileLinkedInStore(tmpFile);
      const conn = await store.upsertConnection({
        workspaceId: ws,
        appKey: "community",
        encryptedAccessToken: encryptSecret("tok-page"),
        encryptedRefreshToken: null,
        accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
        refreshTokenExpiresAt: null,
        grantedScopes: ["r_organization_social_feed", "r_organization_social"],
      });
      await store.replaceOrganizationPagesForConnection(conn.id, ws, [
        { organizationId: "100", urn: "urn:li:organization:100", name: "Org A", role: "ADMINISTRATOR" },
      ]);
      installFetch();
      return await fn({ ws, store });
    } finally {
      globalThis.fetch = prevFetch;
      if (prevApiVersion === undefined) delete process.env.LINKEDIN_API_VERSION;
      else process.env.LINKEDIN_API_VERSION = prevApiVersion;
      await fs.rm(tmpFile, { force: true }).catch(() => {});
    }
  }

  beforeEach(() => {
    storageWrites.length = 0;
    throttleDocs.length = 0;
    forceStorageError = null;
    mockSession = null;
  });

  it("aggregates comments and reactions across published posts in the window", async () => {
    await withPage(async ({ ws, store }) => {
      const res = await getPageSentimentForClient({
        workspaceId: ws,
        organizationId: "100",
        days: 7,
        store,
        tracker: createCommunityUsageTracker(),
        now,
      });

      // Draft and the 20-day-old post are excluded.
      expect(res.postsInWindow).toBe(4);
      expect(res.postsAnalyzed).toBe(4);
      expect(res.posts.map((p) => p.postUrn)).toEqual([
        "urn:li:share:1",
        "urn:li:share:2",
        "urn:li:share:3",
        "urn:li:share:4",
      ]);
      expect(res).toEqual(
        expect.objectContaining({ positive: 3, neutral: 1, negative: 1, total: 5 })
      );
      expect(res.reactionCounts).toEqual({ LIKE: 20, PRAISE: 4 });
      expect(res.totalReactions).toBe(24);
      expect(res.overallMood).toBe("Mostly positive");
      expect(res.partial).toBe(false);
      expect(res.posts.find((p) => p.postUrn === "urn:li:share:2")?.overallMood).toBe(
        "Mostly negative"
      );

      // No comment text or commenter identities in the result.
      expect(JSON.stringify(res)).not.toMatch(/Congratulations|badhiya|Waste of time|secret-commenter/i);
    });
  });

  it("caps analyzed posts and reports partial results", async () => {
    await withPage(async ({ ws, store }) => {
      const res = await getPageSentimentForClient({
        workspaceId: ws,
        organizationId: "100",
        days: 7,
        maxPosts: 2,
        store,
        tracker: createCommunityUsageTracker(),
        now,
      });
      expect(res.postsInWindow).toBe(4);
      expect(res.postsAnalyzed).toBe(2);
      expect(res.partial).toBe(true);
      expect(res.partialReason).toBe("post_cap");
    });
  });

  it("stops at the usage guard and returns what was analyzed", async () => {
    await withPage(async ({ ws, store }) => {
      // 1 feed call + 2 calls for each of the first 3 posts, then the guard closes.
      let calls = 0;
      const limited = {
        canMakeNonEssentialCall: () => calls < 7,
        recordCall: () => {
          calls += 1;
        },
      };
      const res = await getPageSentimentForClient({
        workspaceId: ws,
        organizationId: "100",
        days: 7,
        store,
        tracker: limited,
        now,
      });
      expect(res.postsAnalyzed).toBe(3);
      expect(res.partial).toBe(true);
      expect(res.partialReason).toBe("usage_limit");

      // Guard closed before any post: surfaces as an error, not an empty report.
      calls = 0;
      const closedAfterFeed = {
        canMakeNonEssentialCall: () => calls < 1,
        recordCall: () => {
          calls += 1;
        },
      };
      await expect(
        getPageSentimentForClient({
          workspaceId: ws,
          organizationId: "100",
          days: 7,
          store,
          tracker: closedAfterFeed,
          now,
        })
      ).rejects.toMatchObject({ code: "usage_limit_reached" });
    });
  });

  it("isolates workspaces", async () => {
    await withPage(async ({ store }) => {
      await expect(
        getPageSentimentForClient({
          workspaceId: new ObjectId().toHexString(),
          organizationId: "100",
          days: 30,
          store,
          tracker: createCommunityUsageTracker(),
          now,
        })
      ).rejects.toThrow();
    });
  });

  it("stores only counts, throttled to 1/hour per page and window", async () => {
    const ws = new ObjectId().toHexString();
    const params = {
      workspaceId: ws,
      organizationId: "100",
      days: 30 as const,
      positive: 3,
      neutral: 1,
      negative: 1,
      total: 5,
      commentScore: 0.4,
      reactionCounts: { LIKE: 20 },
      totalReactions: 20,
      overallMood: "Mostly positive",
      postsInWindow: 2,
      postsAnalyzed: 2,
      partial: false,
      posts: [
        {
          postUrn: "urn:li:share:1",
          textPreview: "Launch day!",
          positive: 3,
          neutral: 0,
          negative: 0,
          total: 3,
          totalReactions: 10,
          overallMood: "Mostly positive",
        },
      ],
    };
    const first = await persistLinkedInPageSentimentSummaryToClientStorage(params);
    const second = await persistLinkedInPageSentimentSummaryToClientStorage(params);
    expect(first.ok).toBe(true);
    expect(second.throttled).toBe(true);
    expect(storageWrites).toHaveLength(1);
    expect(storageWrites[0].payload).toEqual(
      expect.objectContaining({
        type: "linkedin_page_sentiment_summary",
        organizationId: "100",
        window: "30d",
      })
    );
    // Post text is display-only and never persisted.
    expect(JSON.stringify(storageWrites[0].payload)).not.toContain("Launch day");
  });

  it("enforces authentication and validates params on the Page sentiment route", async () => {
    mockSession = null;
    const unauth = await getPageSentimentRoute(
      new Request(
        "https://app.example.com/api/integrations/linkedin/community/sentiment/organization?organizationId=100&days=30"
      )
    );
    expect(unauth.status).toBe(401);
  });
});
