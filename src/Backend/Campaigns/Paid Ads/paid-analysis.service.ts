import type { CampaignRecord } from "../All Campaigns/campaigns.types";
import type { CampaignAnalysis } from "../Campaign Analysis/analysis.types";
import type { GraphFetchFn } from "../Campaign Analysis/fetchers/instagram.fetcher";
import { CampaignAnalysisServiceError } from "../Campaign Analysis/analysis.types";
import { resolveSentimentLlmConfig } from "../Sentiment";
import {
  getLocalCampaignLeadsSummary,
  mergeLocalLeadsIntoDailySeries,
} from "./leads.service";
import { fetchLinkedInPaidCampaignAnalytics } from "./linkedin-ads.service";
import {
  fetchMetaPaidCampaignAnalytics,
  getWorkspaceMetaUserAuth,
  listMetaAdAccounts,
} from "./meta-ads.service";
import type { PaidCampaignMetricsSummary } from "./paid.types";

function buildPaidDto(
  campaign: CampaignRecord,
  fromDate: string,
  toDate: string,
  paidMetrics: PaidCampaignMetricsSummary | undefined,
  capabilities: CampaignAnalysis["capabilities"]
): CampaignAnalysis {
  const defaultEngine = resolveSentimentLlmConfig() ? "llm" : "rule-based";
  return {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      channel: campaign.channel,
      type: campaign.campaignType,
      status: campaign.status,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      accountName:
        paidMetrics?.adAccountName ??
        campaign.adAccountName ??
        campaign.targetAccountName ??
        null,
    },
    range: { from: fromDate.slice(0, 10), to: toDate.slice(0, 10) },
    fetchedAt: new Date().toISOString(),
    truncated: false,
    capabilities,
    kpis: {
      reach: paidMetrics?.reach ?? null,
      impressions: paidMetrics?.impressions ?? null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      engagementRate: paidMetrics?.ctr !== null && paidMetrics?.ctr !== undefined
        ? Number((paidMetrics.ctr / 100).toFixed(4))
        : null,
      postsCount: paidMetrics?.ads.length ?? 0,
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
      engine: defaultEngine,
    },
    ...(paidMetrics ? { paidMetrics } : {}),
  };
}

export async function analyzePaidCampaign(params: {
  workspaceId: string;
  clientEmail?: string;
  campaign: CampaignRecord;
  fromDate: string;
  toDate: string;
  graphFetch?: GraphFetchFn;
}): Promise<CampaignAnalysis> {
  const { workspaceId, campaign, fromDate, toDate } = params;

  if (campaign.channel === "linkedin") {
    const clientId = params.clientEmail?.trim();
    if (!clientId) {
      return buildPaidDto(campaign, fromDate, toDate, undefined, {
        organic: false,
        paid: false,
        reason:
          "Connect your LinkedIn Ads account under Social Integrations to view Paid Ad spend, clicks, and leads.",
      });
    }

    const paidMetrics = await fetchLinkedInPaidCampaignAnalytics({
      clientId,
      adAccountId: campaign.adAccountId || campaign.targetAccountId,
      campaignName: campaign.name,
      plannedBudget: campaign.budget,
      fallbackCurrency: campaign.currency,
      fromDate,
      toDate,
    });

    return buildPaidDto(campaign, fromDate, toDate, paidMetrics, {
      organic: false,
      paid: true,
    });
  }

  // Meta (Facebook / Instagram) Paid Campaign Analytics + In-App Lead Forms
  const localLeads = await getLocalCampaignLeadsSummary(workspaceId, campaign.id);

  let paidMetrics: PaidCampaignMetricsSummary | null = null;
  let fallbackNote: string | undefined;

  try {
    const { accessToken, grantedScopes } = await getWorkspaceMetaUserAuth(
      workspaceId
    );
    const hasAdsScope =
      grantedScopes.includes("ads_read") ||
      grantedScopes.includes("ads_management");

    if (hasAdsScope || grantedScopes.length === 0) {
      let resolvedAdAccountId = campaign.adAccountId || "";
      let resolvedAdAccountName = campaign.adAccountName || null;

      if (!resolvedAdAccountId) {
        const discovery = await listMetaAdAccounts(workspaceId);
        if (discovery.hasAdsRead && discovery.accounts.length > 0) {
          resolvedAdAccountId = discovery.accounts[0].id;
          resolvedAdAccountName = discovery.accounts[0].name;
        }
      }

      if (resolvedAdAccountId) {
        paidMetrics = await fetchMetaPaidCampaignAnalytics({
          accessToken,
          adAccountId: resolvedAdAccountId,
          adAccountName: resolvedAdAccountName,
          campaignName: campaign.name,
          plannedBudget: campaign.budget,
          fallbackCurrency: campaign.currency,
          remoteCampaignId: campaign.remoteCampaignId,
          leadFormId: campaign.leadFormId,
          leadFormName: campaign.leadFormName,
          fromDate,
          toDate,
          graphFetch: params.graphFetch,
        });
      } else {
        fallbackNote =
          "No Meta Ad Account linked yet — showing in-app Paid Lead Form captures & planned budget. Link an Ad Account or Marketing Token to sync live Ad Spend.";
      }
    } else {
      fallbackNote =
        "Meta Marketing API (ads_read) is not yet enabled on your Meta App — showing real in-app Lead Form captures & planned budget. Add a Marketing Token in Social Integrations → Meta anytime to sync Spend.";
    }
  } catch (err) {
    fallbackNote =
      err instanceof CampaignAnalysisServiceError
        ? `${err.message} (Showing in-app Lead Form captures & planned budget.)`
        : "Showing in-app Lead Form captures & planned budget.";
  }

  if (!paidMetrics) {
    const dailyWithLocal = mergeLocalLeadsIntoDailySeries(
      [],
      localLeads.dailyByDate
    );
    const firstForm = localLeads.forms[0];
    const fallbackSummary: PaidCampaignMetricsSummary = {
      adAccountId: campaign.adAccountId ?? null,
      adAccountName: campaign.adAccountName ?? null,
      remoteCampaignId: campaign.remoteCampaignId ?? null,
      remoteStatus: campaign.remoteStatus ?? null,
      currency: campaign.currency || "USD",
      plannedBudget: campaign.budget,
      spend: null,
      budgetRemaining: null,
      budgetUtilizationPct: null,
      impressions: null,
      reach: null,
      clicks: null,
      ctr: null,
      cpc: null,
      cpm: null,
      leads: localLeads.totalLeads,
      costPerLead: null,
      leadFormId: campaign.leadFormId ?? firstForm?.id ?? null,
      leadFormName: campaign.leadFormName ?? firstForm?.name ?? null,
      daily: dailyWithLocal,
      ads: [],
      note: fallbackNote,
    };
    return buildPaidDto(campaign, fromDate, toDate, fallbackSummary, {
      organic: false,
      paid: true,
    });
  }

  const totalCombinedLeads =
    (paidMetrics.leads ?? 0) + localLeads.totalLeads;
  const combinedCpl =
    paidMetrics.spend !== null && totalCombinedLeads > 0
      ? Number((paidMetrics.spend / totalCombinedLeads).toFixed(2))
      : paidMetrics.costPerLead;

  const mergedPaid: PaidCampaignMetricsSummary = {
    ...paidMetrics,
    leads: totalCombinedLeads,
    costPerLead: combinedCpl,
    leadFormId:
      paidMetrics.leadFormId ?? localLeads.forms[0]?.id ?? null,
    leadFormName:
      paidMetrics.leadFormName ?? localLeads.forms[0]?.name ?? null,
    daily: mergeLocalLeadsIntoDailySeries(
      paidMetrics.daily,
      localLeads.dailyByDate
    ),
  };

  return buildPaidDto(campaign, fromDate, toDate, mergedPaid, {
    organic: false,
    paid: true,
  });
}
