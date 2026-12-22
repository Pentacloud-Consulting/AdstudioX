import { describe, expect, it, vi } from "vitest";
import {
  buildAggregatedExportPayload,
  type CampaignAnalysis,
} from "@/Backend/Campaigns/Campaign Analysis";
import {
  extractMetaLeadsFromActions,
  fetchMetaPaidCampaignAnalytics,
  launchMetaPaidAdCampaign,
  mergeLocalLeadsIntoDailySeries,
} from "@/Backend/Campaigns/Paid Ads";
import { MetaApiError } from "@/Backend/Meta/graphClient";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

describe("Phase 2 Paid Ads Backend", () => {
  it("extracts lead counts accurately from Meta actions array", () => {
    expect(
      extractMetaLeadsFromActions([
        { action_type: "link_click", value: "120" },
        { action_type: "onsite_conversion.lead_grouped", value: "14" },
      ])
    ).toBe(14);

    expect(
      extractMetaLeadsFromActions([
        { action_type: "onsite_conversion.lead_grouped", value: "10" },
        { action_type: "lead", value: "16" },
      ])
    ).toBe(16);

    expect(extractMetaLeadsFromActions([])).toBeNull();
  });

  it("fetches Meta Paid Campaign Insights, computes CPL/budget utilization, and handles ads_read permission errors", async () => {
    const mockGraphFetch = vi.fn(async (path: string, opts?: { query?: Record<string, unknown> }) => {
      if (path === "/act_12345/campaigns") {
        return {
          data: [
            {
              id: "meta_camp_1",
              name: "Zuhaib paid",
              objective: "OUTCOME_LEADS",
              status: "ACTIVE",
              effective_status: "ACTIVE",
            },
          ],
        };
      }
      if (path === "/meta_camp_1/insights" && opts?.query?.time_increment === 1) {
        return {
          data: [
            {
              date_start: "2026-12-16",
              spend: "450.00",
              impressions: "12000",
              clicks: "310",
              actions: [{ action_type: "lead", value: "9" }],
            },
          ],
        };
      }
      if (path === "/meta_camp_1/insights") {
        return {
          data: [
            {
              spend: "450.00",
              impressions: "12000",
              reach: "9800",
              clicks: "310",
              ctr: "2.58",
              cpc: "1.45",
              cpm: "37.50",
              actions: [{ action_type: "lead", value: "9" }],
              cost_per_action_type: [{ action_type: "lead", value: "50.00" }],
            },
          ],
        };
      }
      if (path === "/meta_camp_1/ads") {
        return {
          data: [
            {
              id: "ad_1",
              name: "Lead Video Ad",
              status: "ACTIVE",
              effective_status: "ACTIVE",
              insights: {
                data: [
                  {
                    spend: "450.00",
                    impressions: "12000",
                    reach: "9800",
                    clicks: "310",
                    ctr: "2.58",
                    cpc: "1.45",
                    actions: [{ action_type: "lead", value: "9" }],
                    cost_per_action_type: [{ action_type: "lead", value: "50.00" }],
                  },
                ],
              },
            },
          ],
        };
      }
      return { data: [] };
    });

    const summary = await fetchMetaPaidCampaignAnalytics({
      accessToken: "tok",
      adAccountId: "12345",
      adAccountName: "Zuhaib Ad Account",
      campaignName: "Zuhaib paid",
      plannedBudget: 1000,
      fallbackCurrency: "INR",
      fromDate: "2026-12-16",
      toDate: "2026-12-23",
      graphFetch: mockGraphFetch as unknown as typeof import("@/Backend/Meta/graphClient").metaGraphFetch,
    });

    expect(summary.adAccountId).toBe("act_12345");
    expect(summary.remoteCampaignId).toBe("meta_camp_1");
    expect(summary.spend).toBe(450);
    expect(summary.budgetRemaining).toBe(550);
    expect(summary.budgetUtilizationPct).toBe(45);
    expect(summary.leads).toBe(9);
    expect(summary.costPerLead).toBe(50);
    expect(summary.daily).toHaveLength(1);
    expect(summary.ads).toHaveLength(1);

    const permFailFetch = vi.fn(async () => {
      throw new MetaApiError(
        403,
        { code: 200, message: "Missing ads_read permission" },
        "Forbidden"
      );
    });

    await expect(
      fetchMetaPaidCampaignAnalytics({
        accessToken: "tok",
        adAccountId: "act_12345",
        campaignName: "Zuhaib paid",
        plannedBudget: 1000,
        fallbackCurrency: "INR",
        fromDate: "2026-12-16",
        toDate: "2026-12-23",
        graphFetch: permFailFetch as unknown as typeof import("@/Backend/Meta/graphClient").metaGraphFetch,
      })
    ).rejects.toMatchObject({ code: "missing_permission" });
  });

  it("validates Lead Form & Daily Budget before attempting Paid Ad launch", async () => {
    await expect(
      launchMetaPaidAdCampaign({
        workspaceId: "ws1",
        campaignId: "c1",
        adAccountId: "act_123",
        pageId: "p1",
        dailyBudget: 500,
        adObjective: "OUTCOME_LEADS",
        mediaAssetId: "m1",
        primaryText: "Get a quote",
        headline: "Special Offer",
        ctaType: "SIGN_UP",
      })
    ).rejects.toMatchObject({ code: "validation_error" });

    await expect(
      launchMetaPaidAdCampaign({
        workspaceId: "ws1",
        campaignId: "c1",
        adAccountId: "act_123",
        pageId: "p1",
        dailyBudget: 0,
        adObjective: "OUTCOME_TRAFFIC",
        destinationUrl: "https://adstudiox.com",
        mediaAssetId: "m1",
        primaryText: "Visit now",
        headline: "Special Offer",
        ctaType: "LEARN_MORE",
      })
    ).rejects.toMatchObject({ code: "validation_error" });

    await expect(
      launchMetaPaidAdCampaign({
        workspaceId: "ws1",
        campaignId: "c1",
        adAccountId: "act_123",
        pageId: "p1",
        dailyBudget: 500,
        adObjective: "OUTCOME_TRAFFIC",
        destinationUrl: "https://adstudiox.com",
        mediaAssetId: "m1",
        primaryText: "Run on both FB & IG",
        headline: "Special Offer",
        ctaType: "LEARN_MORE",
        placementTarget: "both",
        fbAspectRatio: "1:1",
        igAspectRatio: "4:5",
      })
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("includes paidMetrics summary in aggregated report BYOS export payload", () => {
    const paidAnalysis: CampaignAnalysis = {
      campaign: {
        id: "camp-paid-1",
        name: "Zuhaib paid",
        channel: "facebook",
        type: "paid",
        status: "active",
        startDate: "2026-12-16",
        endDate: "2026-12-23",
        accountName: "Zuhaib Ad Account",
      },
      range: { from: "2026-12-16", to: "2026-12-23" },
      fetchedAt: "2026-12-16T10:00:00.000Z",
      truncated: false,
      capabilities: { organic: false, paid: true },
      kpis: {
        reach: 9800,
        impressions: 12000,
        likes: null,
        comments: null,
        shares: null,
        saves: null,
        engagementRate: 0.0258,
        postsCount: 1,
      },
      posts: [],
      sentiment: {
        positive: 0,
        neutral: 0,
        negative: 0,
        total: 0,
        byDay: [],
        topPositive: [],
        topNegative: [],
        engine: "rule-based",
      },
      paidMetrics: {
        adAccountId: "act_12345",
        adAccountName: "Zuhaib Ad Account",
        remoteCampaignId: "meta_camp_1",
        remoteStatus: "ACTIVE",
        currency: "INR",
        plannedBudget: 1000,
        spend: 450,
        budgetRemaining: 550,
        budgetUtilizationPct: 45,
        impressions: 12000,
        reach: 9800,
        clicks: 310,
        ctr: 2.58,
        cpc: 1.45,
        cpm: 37.5,
        leads: 9,
        costPerLead: 50,
        daily: [],
        ads: [],
      },
    };

    const exported = buildAggregatedExportPayload(paidAnalysis, "report") as {
      paidMetrics?: { spend?: number; leads?: number; costPerLead?: number };
    };
    expect(exported.paidMetrics?.spend).toBe(450);
    expect(exported.paidMetrics?.leads).toBe(9);
    expect(exported.paidMetrics?.costPerLead).toBe(50);
  });

  it("merges local Hosted Lead Form submissions into daily Paid Ads series cleanly", () => {
    const merged = mergeLocalLeadsIntoDailySeries(
      [{ date: "2026-12-16", spend: 200, impressions: 5000, clicks: 80, leads: 2 }],
      new Map([
        ["2026-12-16", 3],
        ["2026-12-17", 4],
      ])
    );
    expect(merged).toEqual([
      { date: "2026-12-16", spend: 200, impressions: 5000, clicks: 80, leads: 5 },
      { date: "2026-12-17", spend: 0, impressions: 0, clicks: 0, leads: 4 },
    ]);
  });

  it("enforces auth on Paid Ads, Lead Forms, and Marketing Token routes", async () => {
    const accountsRoute = await import("@/app/api/campaigns/paid/accounts/route");
    const launchRoute = await import("@/app/api/campaigns/[id]/launch/route");
    const formsRoute = await import("@/app/api/campaigns/paid/forms/route");
    const leadsRoute = await import("@/app/api/campaigns/paid/leads/route");
    const syncRoute = await import("@/app/api/campaigns/paid/leads/sync/route");
    const tokenRoute = await import("@/app/api/integrations/meta/ads-token/route");

    const r1 = await accountsRoute.GET(
      new Request("http://localhost/api/campaigns/paid/accounts")
    );
    expect(r1.status).toBe(401);

    const r2 = await launchRoute.POST(
      new Request("http://localhost/api/campaigns/c1/launch", { method: "POST" }),
      { params: Promise.resolve({ id: "c1" }) }
    );
    expect(r2.status).toBe(401);

    const r3 = await formsRoute.GET(
      new Request("http://localhost/api/campaigns/paid/forms")
    );
    expect(r3.status).toBe(401);

    const r4 = await leadsRoute.GET(
      new Request("http://localhost/api/campaigns/paid/leads")
    );
    expect(r4.status).toBe(401);

    const r5 = await syncRoute.POST(
      new Request("http://localhost/api/campaigns/paid/leads/sync", { method: "POST" })
    );
    expect(r5.status).toBe(401);

    const r6 = await tokenRoute.POST(
      new Request("http://localhost/api/integrations/meta/ads-token", { method: "POST" })
    );
    expect(r6.status).toBe(401);
  });

  it("hides Assets, Templates, Campaigns, and Paid Leads when client BYOS MongoDB is disconnected", async () => {
    const { listCreativeAssets, listTemplates, createTemplate } = await import(
      "@/Backend/Creative Studio"
    );
    const { listCampaigns, createCampaign } = await import(
      "@/Backend/Campaigns/All Campaigns"
    );
    const { listLeadForms, listPaidLeadsOverview } = await import(
      "@/Backend/Campaigns/Paid Ads"
    );

    const disconnectedOpts = {
      storageOrgId: "disconnected-test-org",
      workspaceSlug: "disconnected-test-org",
    };

    expect(
      await listCreativeAssets(
        "6b16abfcb81ab45a494c01e1",
        "all",
        disconnectedOpts
      )
    ).toEqual([]);
    expect(
      await listTemplates({
        workspaceId: "6b16abfcb81ab45a494c01e1",
        ...disconnectedOpts,
      })
    ).toEqual([]);
    expect(
      await listCampaigns({
        workspaceId: "6b16abfcb81ab45a494c01e1",
        ...disconnectedOpts,
      })
    ).toEqual([]);
    expect(await listLeadForms("6b16abfcb81ab45a494c01e1")).toEqual([]);
    const overview = await listPaidLeadsOverview("6b16abfcb81ab45a494c01e1");
    expect(overview.leads).toEqual([]);
    expect(overview.forms).toEqual([]);

    await expect(
      createCampaign({
        workspaceId: "6b16abfcb81ab45a494c01e1",
        storageOrgId: "disconnected-test-org",
        name: "Should fail when disconnected",
        objective: "Test",
        campaignType: "organic",
        channel: "facebook",
        startDate: "2026-12-16",
        endDate: "2026-12-20",
      })
    ).rejects.toThrow(/No BYOS storage connected|MongoDB storage is disconnected/i);

    await expect(
      createTemplate({
        workspaceId: "6b16abfcb81ab45a494c01e1",
        storageOrgId: "disconnected-test-org",
        name: "Should fail",
        channel: "instagram",
        presetId: "ig-square",
        headline: "Hi",
        bodyCopy: "",
        ctaLabel: "Learn More",
      })
    ).rejects.toThrow(/No BYOS storage connected|MongoDB storage is disconnected/i);
  });
});

