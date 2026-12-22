import { ObjectId } from "mongodb";
import { updateCampaign } from "@/Backend/Campaigns/All Campaigns";
import {
  CampaignAnalysisServiceError,
} from "../Campaign Analysis/analysis.types";
import type { GraphFetchFn } from "../Campaign Analysis/fetchers/instagram.fetcher";
import { getCollections } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { getWorkspaceMediaAssets, readMediaFileBuffer } from "@/Backend/Media/storage";
import { MetaApiError, metaGraphFetch } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";
import type {
  LaunchMetaPaidAdInput,
  LaunchMetaPaidAdResult,
  MetaAdAccountItem,
  MetaLeadFormItem,
  PaidAdBreakdownRow,
  PaidCampaignMetricsSummary,
  PaidDailyMetricPoint,
} from "./paid.types";

interface RawAdAccountNode {
  id?: string;
  account_id?: string;
  name?: string;
  currency?: string;
  account_status?: number;
  amount_spent?: string;
}

interface RawLeadFormNode {
  id?: string;
  name?: string;
  status?: string;
  leads_count?: number;
}

interface RawActionMetric {
  action_type?: string;
  value?: string | number;
}

interface RawMetaInsightRow {
  date_start?: string;
  date_stop?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  ctr?: string;
  cpc?: string;
  cpm?: string;
  actions?: RawActionMetric[];
  cost_per_action_type?: RawActionMetric[];
}

interface RawMetaCampaignNode {
  id?: string;
  name?: string;
  objective?: string;
  status?: string;
  effective_status?: string;
}

interface RawMetaAdNode {
  id?: string;
  name?: string;
  status?: string;
  effective_status?: string;
  insights?: {
    data?: RawMetaInsightRow[];
  };
}

const LEAD_ACTION_TYPES = new Set([
  "lead",
  "onsite_conversion.lead_grouped",
  "offsite_conversion.fb_pixel_lead",
  "onsite_web_lead",
  "leadgen_grouped",
]);

function toNullableNum(val: unknown): number | null {
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val === "string" && val.trim()) {
    const parsed = Number.parseFloat(val.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function extractMetaLeadsFromActions(
  actions?: RawActionMetric[]
): number | null {
  if (!Array.isArray(actions) || actions.length === 0) return null;
  let foundAny = false;
  let best = 0;

  for (const act of actions) {
    if (!act.action_type || !LEAD_ACTION_TYPES.has(act.action_type)) continue;
    const num = toNullableNum(act.value);
    if (num !== null) {
      foundAny = true;
      if (act.action_type === "lead") {
        return Math.round(num);
      }
      best = Math.max(best, Math.round(num));
    }
  }
  return foundAny ? best : 0;
}

function extractMetaCplFromCosts(
  costPerAction?: RawActionMetric[]
): number | null {
  if (!Array.isArray(costPerAction) || costPerAction.length === 0) return null;
  for (const cpa of costPerAction) {
    if (!cpa.action_type || !LEAD_ACTION_TYPES.has(cpa.action_type)) continue;
    const num = toNullableNum(cpa.value);
    if (num !== null) return Number(num.toFixed(2));
  }
  return null;
}

export function normalizeAdAccountId(rawId: string): string {
  const trimmed = rawId.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("act_") ? trimmed : `act_${trimmed}`;
}

export async function getWorkspaceMetaUserAuth(workspaceId: string): Promise<{
  accessToken: string;
  grantedScopes: string[];
}> {
  if (!isMongoConfigured() || !ObjectId.isValid(workspaceId)) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "Connect your Meta account under Social Integrations to access Ads Manager.",
      400
    );
  }

  const { metaConnections } = await getCollections();
  const metaConn = await metaConnections.findOne({
    workspaceId: new ObjectId(workspaceId),
    status: "connected",
  });

  if (!metaConn) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "No connected Meta user account found. Connect Meta in Social Integrations first.",
      400
    );
  }

  const rawToken = metaConn.encryptedAdsToken || metaConn.encryptedUserToken;
  if (!rawToken) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "No connected Meta user account found. Connect Meta in Social Integrations first.",
      400
    );
  }

  const mergedScopes = Array.from(
    new Set([
      ...(metaConn.grantedScopes ?? []),
      ...(metaConn.adsGrantedScopes ?? []),
    ])
  );

  return {
    accessToken: decryptSecret(rawToken),
    grantedScopes: mergedScopes,
  };
}

export async function listMetaAdAccounts(workspaceId: string): Promise<{
  accounts: MetaAdAccountItem[];
  metaConnected: boolean;
  hasAdsRead: boolean;
  hasAdsManagement: boolean;
  hasLeadsRetrieval: boolean;
  errorMessage?: string;
}> {
  let auth: { accessToken: string; grantedScopes: string[] };
  try {
    auth = await getWorkspaceMetaUserAuth(workspaceId);
  } catch (err) {
    return {
      accounts: [],
      metaConnected: false,
      hasAdsRead: false,
      hasAdsManagement: false,
      hasLeadsRetrieval: false,
      errorMessage: err instanceof Error ? err.message : undefined,
    };
  }

  const scopes = new Set(auth.grantedScopes);
  const hasAdsRead = scopes.has("ads_read") || scopes.has("ads_management");
  const hasAdsManagement = scopes.has("ads_management");
  const hasLeadsRetrieval = scopes.has("leads_retrieval");

  try {
    const res = await metaGraphFetch<{ data?: RawAdAccountNode[] }>(
      "/me/adaccounts",
      {
        host: "facebook",
        method: "GET",
        query: {
          fields: "id,account_id,name,currency,account_status,amount_spent",
          limit: 50,
        },
        accessToken: auth.accessToken,
        timeoutMs: 10_000,
      }
    );

    const accounts: MetaAdAccountItem[] = (res.data ?? [])
      .filter((a) => Boolean(a.id || a.account_id))
      .map((a) => {
        const accountId = String(
          a.account_id || (a.id ?? "").replace(/^act_/, "")
        );
        const id = a.id ? normalizeAdAccountId(a.id) : normalizeAdAccountId(accountId);
        return {
          id,
          accountId,
          name: a.name || id,
          currency: a.currency || "USD",
          accountStatus: typeof a.account_status === "number" ? a.account_status : 1,
          amountSpent: a.amount_spent || "0",
        };
      });

    return {
      accounts,
      metaConnected: true,
      hasAdsRead: hasAdsRead || accounts.length > 0,
      hasAdsManagement,
      hasLeadsRetrieval,
    };
  } catch (err) {
    const msg =
      err instanceof MetaApiError
        ? err.message
        : "Enable ads_read & ads_management in Meta OAuth to load your Ad Accounts.";
    return {
      accounts: [],
      metaConnected: true,
      hasAdsRead: false,
      hasAdsManagement,
      hasLeadsRetrieval,
      errorMessage: msg,
    };
  }
}

export async function listPageLeadForms(
  workspaceId: string,
  pageId: string
): Promise<{ forms: MetaLeadFormItem[]; errorMessage?: string }> {
  if (!isMongoConfigured() || !ObjectId.isValid(workspaceId) || !pageId.trim()) {
    return { forms: [] };
  }

  const { socialConnections } = await getCollections();
  const pageConn = await socialConnections.findOne({
    workspaceId: new ObjectId(workspaceId),
    platform: "facebook",
    status: "connected",
    externalAccountId: pageId.trim(),
  });

  if (!pageConn) {
    return { forms: [], errorMessage: "Connected Facebook Page not found." };
  }

  try {
    const pageToken = decryptSecret(pageConn.encryptedAccessToken);
    const res = await metaGraphFetch<{ data?: RawLeadFormNode[] }>(
      `/${pageConn.externalAccountId}/leadgen_forms`,
      {
        host: "facebook",
        method: "GET",
        query: {
          fields: "id,name,status,leads_count",
          limit: 50,
        },
        accessToken: pageToken,
        timeoutMs: 10_000,
      }
    );

    const forms: MetaLeadFormItem[] = (res.data ?? [])
      .filter((f) => Boolean(f.id))
      .map((f) => ({
        id: String(f.id),
        name: f.name || `Form ${f.id}`,
        status: f.status || "ACTIVE",
        leadsCount: typeof f.leads_count === "number" ? f.leads_count : null,
      }));

    return { forms };
  } catch (err) {
    return {
      forms: [],
      errorMessage:
        err instanceof MetaApiError
          ? err.message
          : "Authorize leads_retrieval to load Facebook Page Lead Forms.",
    };
  }
}

function mapMetaPaidError(
  err: unknown,
  context: string
): CampaignAnalysisServiceError {
  if (err instanceof CampaignAnalysisServiceError) return err;
  if (err instanceof MetaApiError) {
    if (err.isAuthError) {
      return new CampaignAnalysisServiceError(
        "token_expired",
        "Your Meta access token has expired. Reconnect Meta under Social Integrations.",
        401
      );
    }
    if (err.isPermissionError) {
      return new CampaignAnalysisServiceError(
        "missing_permission",
        err.message ||
          `Missing Meta Marketing permission (${context}). Authorize ads_read / ads_management in Social Integrations.`,
        403
      );
    }
    if (err.isRateLimit) {
      return new CampaignAnalysisServiceError(
        "rate_limited",
        "Meta Ads API rate limit reached. Please retry in a few minutes.",
        429
      );
    }
    return new CampaignAnalysisServiceError("validation_error", err.message, 400);
  }
  return new CampaignAnalysisServiceError(
    "timeout",
    err instanceof Error ? err.message : `Failed during ${context}.`,
    502
  );
}

export async function fetchMetaPaidCampaignAnalytics(params: {
  accessToken: string;
  adAccountId: string;
  adAccountName?: string | null;
  campaignName: string;
  plannedBudget: number;
  fallbackCurrency: string;
  remoteCampaignId?: string | null;
  leadFormId?: string | null;
  leadFormName?: string | null;
  fromDate: string;
  toDate: string;
  graphFetch?: GraphFetchFn;
}): Promise<PaidCampaignMetricsSummary> {
  const graphFetch = params.graphFetch ?? metaGraphFetch;
  const actId = normalizeAdAccountId(params.adAccountId);
  const timeRange = JSON.stringify({
    since: params.fromDate.slice(0, 10),
    until: params.toDate.slice(0, 10),
  });

  try {
    // 1. Discover matching Meta Ad Campaign ID in the Ad Account
    const campaignsRes = await graphFetch<{ data?: RawMetaCampaignNode[] }>(
      `/${actId}/campaigns`,
      {
        host: "facebook",
        method: "GET",
        query: {
          fields: "id,name,objective,status,effective_status",
          limit: 100,
        },
        accessToken: params.accessToken,
        timeoutMs: 10_000,
      }
    );

    const remoteCampaigns = campaignsRes.data ?? [];
    const matchedCampaign =
      (params.remoteCampaignId
        ? remoteCampaigns.find((c) => c.id === params.remoteCampaignId)
        : undefined) ??
      remoteCampaigns.find(
        (c) =>
          (c.name ?? "").trim().toLowerCase() ===
          params.campaignName.trim().toLowerCase()
      );

    const targetEdge = matchedCampaign?.id
      ? `/${matchedCampaign.id}`
      : `/${actId}`;

    const insightFields =
      "spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type";

    const [summaryRes, dailyRes, adsRes] = await Promise.all([
      graphFetch<{ data?: RawMetaInsightRow[] }>(`${targetEdge}/insights`, {
        host: "facebook",
        method: "GET",
        query: {
          fields: insightFields,
          time_range: timeRange,
        },
        accessToken: params.accessToken,
        timeoutMs: 10_000,
      }),
      graphFetch<{ data?: RawMetaInsightRow[] }>(`${targetEdge}/insights`, {
        host: "facebook",
        method: "GET",
        query: {
          fields: "date_start,spend,impressions,clicks,actions",
          time_range: timeRange,
          time_increment: 1,
        },
        accessToken: params.accessToken,
        timeoutMs: 10_000,
      }).catch(() => ({ data: [] as RawMetaInsightRow[] })),
      graphFetch<{ data?: RawMetaAdNode[] }>(`${targetEdge}/ads`, {
        host: "facebook",
        method: "GET",
        query: {
          fields: `id,name,status,effective_status,insights.time_range(${timeRange}){${insightFields}}`,
          limit: 25,
        },
        accessToken: params.accessToken,
        timeoutMs: 10_000,
      }).catch(() => ({ data: [] as RawMetaAdNode[] })),
    ]);

    const row = summaryRes.data?.[0];
    const spend = row ? toNullableNum(row.spend) ?? 0 : 0;
    const impressions = row ? toNullableNum(row.impressions) ?? 0 : 0;
    const reach = row ? toNullableNum(row.reach) : null;
    const clicks = row ? toNullableNum(row.clicks) ?? 0 : 0;
    const ctr = row
      ? toNullableNum(row.ctr)
      : impressions > 0
      ? Number(((clicks / impressions) * 100).toFixed(2))
      : null;
    const cpc = row
      ? toNullableNum(row.cpc)
      : clicks > 0
      ? Number((spend / clicks).toFixed(2))
      : null;
    const cpm = row
      ? toNullableNum(row.cpm)
      : impressions > 0
      ? Number(((spend / impressions) * 1000).toFixed(2))
      : null;

    const leads = row ? extractMetaLeadsFromActions(row.actions) ?? 0 : 0;
    const explicitCpl = row
      ? extractMetaCplFromCosts(row.cost_per_action_type)
      : null;
    const costPerLead =
      explicitCpl !== null
        ? explicitCpl
        : leads > 0
        ? Number((spend / leads).toFixed(2))
        : null;

    const budgetRemaining =
      params.plannedBudget > 0
        ? Number((params.plannedBudget - spend).toFixed(2))
        : null;
    const budgetUtilizationPct =
      params.plannedBudget > 0
        ? Number(((spend / params.plannedBudget) * 100).toFixed(1))
        : null;

    const daily: PaidDailyMetricPoint[] = (dailyRes.data ?? [])
      .filter((d) => Boolean(d.date_start))
      .map((d) => ({
        date: String(d.date_start).slice(0, 10),
        spend: Number((toNullableNum(d.spend) ?? 0).toFixed(2)),
        impressions: Math.round(toNullableNum(d.impressions) ?? 0),
        clicks: Math.round(toNullableNum(d.clicks) ?? 0),
        leads: extractMetaLeadsFromActions(d.actions) ?? 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const ads: PaidAdBreakdownRow[] = (adsRes.data ?? []).map((ad) => {
      const adInsight = ad.insights?.data?.[0];
      const adSpend = adInsight ? toNullableNum(adInsight.spend) ?? 0 : 0;
      const adImpr = adInsight ? toNullableNum(adInsight.impressions) ?? 0 : 0;
      const adReach = adInsight ? toNullableNum(adInsight.reach) : null;
      const adClicks = adInsight ? toNullableNum(adInsight.clicks) ?? 0 : 0;
      const adLeads = adInsight
        ? extractMetaLeadsFromActions(adInsight.actions) ?? 0
        : 0;
      const adCpl =
        (adInsight ? extractMetaCplFromCosts(adInsight.cost_per_action_type) : null) ??
        (adLeads > 0 ? Number((adSpend / adLeads).toFixed(2)) : null);

      return {
        id: ad.id || "",
        name: ad.name || "Untitled Ad",
        status: ad.status || "UNKNOWN",
        effectiveStatus: ad.effective_status,
        spend: Number(adSpend.toFixed(2)),
        impressions: Math.round(adImpr),
        reach: adReach !== null ? Math.round(adReach) : null,
        clicks: Math.round(adClicks),
        ctr: adInsight ? toNullableNum(adInsight.ctr) : null,
        cpc: adInsight ? toNullableNum(adInsight.cpc) : null,
        leads: adLeads,
        costPerLead: adCpl,
      };
    });

    const note = matchedCampaign?.id
      ? `Synced directly with Meta Ads Campaign "${matchedCampaign.name}" (${matchedCampaign.effective_status || matchedCampaign.status}).`
      : `Showing Ad Account (${actId}) window summary. Launch or link a Meta Ad Campaign to isolate single-campaign metrics.`;

    return {
      adAccountId: actId,
      adAccountName: params.adAccountName ?? actId,
      remoteCampaignId: matchedCampaign?.id ?? params.remoteCampaignId ?? null,
      remoteStatus:
        matchedCampaign?.effective_status ?? matchedCampaign?.status ?? null,
      currency: params.fallbackCurrency || "USD",
      plannedBudget: params.plannedBudget,
      spend: Number(spend.toFixed(2)),
      budgetRemaining,
      budgetUtilizationPct,
      impressions: Math.round(impressions),
      reach: reach !== null ? Math.round(reach) : null,
      clicks: Math.round(clicks),
      ctr,
      cpc,
      cpm,
      leads,
      costPerLead,
      leadFormId: params.leadFormId ?? null,
      leadFormName: params.leadFormName ?? null,
      daily,
      ads,
      note,
    };
  } catch (err) {
    throw mapMetaPaidError(err, "Meta Ads Insights");
  }
}

export async function launchMetaPaidAdCampaign(
  input: LaunchMetaPaidAdInput
): Promise<LaunchMetaPaidAdResult> {
  if (input.adObjective === "OUTCOME_LEADS" && !input.leadFormId) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Select a Facebook Lead Form when launching a Leads campaign.",
      400
    );
  }
  if (input.adObjective !== "OUTCOME_LEADS" && !input.destinationUrl?.trim()) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Provide a Destination Website URL for Traffic, Engagement, or Awareness ads.",
      400
    );
  }
  if (!Number.isFinite(input.dailyBudget) || input.dailyBudget <= 0) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Daily budget must be greater than 0 to launch a Paid Ad.",
      400
    );
  }
  if (
    (input.placementTarget === "instagram" ||
      input.placementTarget === "both") &&
    !input.instagramActorId?.trim()
  ) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Select a connected Instagram Business account to run this ad on Instagram.",
      400
    );
  }

  const { accessToken, grantedScopes } = await getWorkspaceMetaUserAuth(
    input.workspaceId
  );
  if (
    grantedScopes.length > 0 &&
    !grantedScopes.includes("ads_management")
  ) {
    throw new CampaignAnalysisServiceError(
      "missing_permission",
      "Missing ads_management permission. Click 'Enable Paid Ads & Leads' in Social Integrations → Meta first.",
      403
    );
  }

  const assets = await getWorkspaceMediaAssets(input.workspaceId, [
    input.mediaAssetId,
  ]);
  const media = assets[0];
  if (!media) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Selected Creative Asset was not found in this workspace.",
      404
    );
  }

  const actId = normalizeAdAccountId(input.adAccountId);
  const initialStatus: "ACTIVE" | "PAUSED" = input.activateImmediately
    ? "ACTIVE"
    : "PAUSED";
  const fileBuffer = await readMediaFileBuffer(media.storageKey);

  try {
    // 1. Upload Image or Video Creative Asset directly to Meta Ad Account
    let imageHash: string | null = null;
    let videoId: string | null = null;

    if (media.mediaType === "video") {
      const videoForm = new FormData();
      videoForm.append(
        "source",
        new Blob([new Uint8Array(fileBuffer)], { type: media.mimeType }),
        media.originalName
      );
      videoForm.append("title", input.headline.slice(0, 80));

      const videoRes = await metaGraphFetch<{ id?: string }>(
        `/${actId}/advideos`,
        {
          host: "facebook_video",
          method: "POST",
          body: videoForm,
          accessToken,
          timeoutMs: 120_000,
        }
      );
      if (!videoRes.id) {
        throw new Error("Meta Ads API did not return an uploaded video ID.");
      }
      videoId = videoRes.id;
    } else {
      const imgForm = new FormData();
      imgForm.append(
        "filename",
        new Blob([new Uint8Array(fileBuffer)], { type: media.mimeType }),
        media.originalName
      );
      const imgRes = await metaGraphFetch<{
        images?: Record<string, { hash?: string }>;
      }>(`/${actId}/adimages`, {
        host: "facebook",
        method: "POST",
        body: imgForm,
        accessToken,
        timeoutMs: 60_000,
      });
      const firstImage = imgRes.images
        ? Object.values(imgRes.images)[0]
        : undefined;
      if (!firstImage?.hash) {
        throw new Error("Meta Ads API did not return an uploaded image hash.");
      }
      imageHash = firstImage.hash;
    }

    // 2. Create Meta Ad Campaign
    const campaignBody = new URLSearchParams({
      name: input.headline.trim() || "adstudioX Paid Campaign",
      objective: input.adObjective,
      status: initialStatus,
      special_ad_categories: JSON.stringify([]),
      is_adset_budget_sharing_enabled: "false",
    });

    const campRes = await metaGraphFetch<{ id?: string }>(
      `/${actId}/campaigns`,
      {
        host: "facebook",
        method: "POST",
        body: campaignBody,
        accessToken,
      }
    );
    if (!campRes.id) {
      throw new Error("Meta Ads API did not return a Campaign ID.");
    }

    // 3. Create Ad Set with Daily Budget, Geo Targeting, and Optimization Goal
    const optimizationGoal =
      input.adObjective === "OUTCOME_LEADS"
        ? "LEAD_GENERATION"
        : input.adObjective === "OUTCOME_AWARENESS"
        ? "REACH"
        : "LINK_CLICKS";

    const dailyBudgetMinorUnits = String(
      Math.max(100, Math.round(input.dailyBudget * 100))
    );

    const targetingPayload: Record<string, unknown> = {
      geo_locations: {
        countries: [(input.countryCode || "IN").toUpperCase()],
      },
      age_min: 18,
      age_max: 65,
    };

    if (input.placementTarget === "both") {
      targetingPayload.publisher_platforms = ["facebook", "instagram"];
    } else if (input.placementTarget === "instagram") {
      targetingPayload.publisher_platforms = ["instagram"];
    } else if (input.placementTarget === "facebook") {
      targetingPayload.publisher_platforms = ["facebook"];
    }

    const adSetBody = new URLSearchParams({
      name: `${input.headline.trim()} - AdSet`,
      campaign_id: campRes.id,
      daily_budget: dailyBudgetMinorUnits,
      billing_event: "IMPRESSIONS",
      optimization_goal: optimizationGoal,
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      targeting: JSON.stringify(targetingPayload),
      status: initialStatus,
    });
    if (input.adObjective === "OUTCOME_LEADS") {
      adSetBody.set("promoted_object", JSON.stringify({ page_id: input.pageId }));
    }

    const adSetRes = await metaGraphFetch<{ id?: string }>(`/${actId}/adsets`, {
      host: "facebook",
      method: "POST",
      body: adSetBody,
      accessToken,
    });
    if (!adSetRes.id) {
      throw new Error("Meta Ads API did not return an Ad Set ID.");
    }

    // 4. Create Ad Creative (supports Lead Form OR Destination URL, Image OR Video)
    const ctaValue =
      input.adObjective === "OUTCOME_LEADS" && input.leadFormId
        ? { lead_gen_form_id: input.leadFormId }
        : { link: input.destinationUrl!.trim() };

    const callToAction = {
      type: input.ctaType,
      value: ctaValue,
    };

    const includeInstagramActor =
      input.placementTarget !== "facebook" && Boolean(input.instagramActorId);

    const objectStorySpec: Record<string, unknown> = {
      page_id: input.pageId,
      ...(includeInstagramActor
        ? { instagram_user_id: input.instagramActorId }
        : {}),
    };

    if (videoId) {
      objectStorySpec.video_data = {
        video_id: videoId,
        title: input.headline.trim(),
        ...(input.subtitle?.trim()
          ? { link_description: input.subtitle.trim() }
          : {}),
        message: input.primaryText.trim(),
        call_to_action: callToAction,
      };
    } else if (imageHash) {
      objectStorySpec.link_data = {
        image_hash: imageHash,
        link:
          input.destinationUrl?.trim() ||
          `https://www.facebook.com/${input.pageId}`,
        name: input.headline.trim(),
        ...(input.subtitle?.trim()
          ? { description: input.subtitle.trim() }
          : {}),
        message: input.primaryText.trim(),
        call_to_action: callToAction,
      };
    }

    const creativeRes = await metaGraphFetch<{ id?: string }>(
      `/${actId}/adcreatives`,
      {
        host: "facebook",
        method: "POST",
        body: new URLSearchParams({
          name: `${input.headline.trim()} - Creative`,
          object_story_spec: JSON.stringify(objectStorySpec),
        }),
        accessToken,
      }
    );
    if (!creativeRes.id) {
      throw new Error("Meta Ads API did not return an Ad Creative ID.");
    }

    // 5. Create Ad linking Ad Set + Creative
    const adRes = await metaGraphFetch<{ id?: string }>(`/${actId}/ads`, {
      host: "facebook",
      method: "POST",
      body: new URLSearchParams({
        name: `${input.headline.trim()} - Ad`,
        adset_id: adSetRes.id,
        creative: JSON.stringify({ creative_id: creativeRes.id }),
        status: initialStatus,
      }),
      accessToken,
    });
    if (!adRes.id) {
      throw new Error("Meta Ads API did not return an Ad ID.");
    }

    await updateCampaign({
      workspaceId: input.workspaceId,
      campaignId: input.campaignId,
      budget: input.dailyBudget,
      ...(input.currency ? { currency: input.currency } : {}),
      adAccountId: actId,
      adAccountName: input.adAccountName ?? actId,
      leadFormId: input.leadFormId,
      leadFormName: input.leadFormName,
      mediaAssetId: input.mediaAssetId,
      destinationUrl: input.destinationUrl,
      headline: input.headline,
      ...(input.subtitle ? { subtitle: input.subtitle } : {}),
      primaryText: input.primaryText,
      ctaType: input.ctaType,
      ...(input.placementTarget ? { placementTarget: input.placementTarget } : {}),
      ...(input.fbAspectRatio ? { fbAspectRatio: input.fbAspectRatio } : {}),
      ...(input.igAspectRatio ? { igAspectRatio: input.igAspectRatio } : {}),
      remoteCampaignId: campRes.id,
      remoteAdSetId: adSetRes.id,
      remoteAdId: adRes.id,
      remoteStatus: initialStatus,
      status: initialStatus === "ACTIVE" ? "active" : "inactive",
    });

    return {
      adAccountId: actId,
      remoteCampaignId: campRes.id,
      remoteAdSetId: adSetRes.id,
      remoteCreativeId: creativeRes.id,
      remoteAdId: adRes.id,
      remoteStatus: initialStatus,
    };
  } catch (err) {
    throw mapMetaPaidError(err, "Meta Paid Ad Launch");
  }
}
