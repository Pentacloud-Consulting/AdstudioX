import { ObjectId } from "mongodb";
import {
  getCampaignById,
  type CampaignRecord,
} from "@/Backend/Campaigns/All Campaigns";
import { classifyComments, resolveSentimentLlmConfig } from "@/Backend/Campaigns/Sentiment";
import { getCollections, type SocialConnectionDoc } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import type { MetaHost } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";
import { aggregateKpis } from "./aggregators/kpi.aggregator";
import { aggregateSentiment } from "./aggregators/sentiment.aggregator";
import {
  CampaignAnalysisServiceError,
  type CampaignAnalysis,
  type CampaignPostSummary,
} from "./analysis.types";
import {
  buildAnalysisCacheKey,
  canForceRefreshCampaign,
  getCachedCampaignAnalysis,
  setCachedCampaignAnalysis,
} from "./cache";
import { analyzePaidCampaign } from "../Paid Ads/paid-analysis.service";
import { fetchFacebookCampaignData } from "./fetchers/facebook.fetcher";
import {
  fetchInstagramCampaignData,
  type GraphFetchFn,
} from "./fetchers/instagram.fetcher";
import {
  getPageSentimentForClient,
  type SentimentWindowDays,
} from "@/Backend/lib/linkedin/sentiment";
import { LinkedInCommunityError } from "@/Backend/lib/linkedin/community";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

/**
 * Computes deterministic UTC bounds for a campaign date window:
 * startDate 00:00:00.000Z to endDate 23:59:59.999Z.
 */
export function resolveCampaignUtcBounds(
  startDate: string,
  endDate?: string
): { fromIso: string; toIso: string; fromMs: number; toMs: number } {
  const startDay = (startDate || "").slice(0, 10);
  const endDay = (endDate || startDay).slice(0, 10) || startDay;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDay)) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Invalid campaign startDate format (expected YYYY-MM-DD).",
      400
    );
  }
  const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDay) ? endDay : startDay;
  const orderedEnd = safeEnd >= startDay ? safeEnd : startDay;

  const fromIso = `${startDay}T00:00:00.000Z`;
  const toIso = `${orderedEnd}T23:59:59.999Z`;
  return {
    fromIso,
    toIso,
    fromMs: Date.parse(fromIso),
    toMs: Date.parse(toIso),
  };
}

function buildEmptyAnalysis(
  campaign: CampaignRecord,
  fromIso: string,
  toIso: string,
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
      accountName: campaign.targetAccountName ?? null,
    },
    range: { from: fromIso, to: toIso },
    fetchedAt: new Date().toISOString(),
    truncated: false,
    capabilities,
    kpis: {
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      engagementRate: null,
      postsCount: 0,
    },
    ...(campaign.channel === "facebook"
      ? {
          reactions: {
            like: 0,
            love: 0,
            haha: 0,
            wow: 0,
            sad: 0,
            angry: 0,
          },
        }
      : {}),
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
  };
}

async function resolveWorkspaceConnectionForCampaign(
  workspaceId: string,
  campaign: CampaignRecord
): Promise<SocialConnectionDoc> {
  if (!isMongoConfigured() || !ObjectId.isValid(workspaceId)) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      `Connect your ${campaign.channel} account in Social Integrations to analyze this campaign.`,
      400
    );
  }

  const { socialConnections } = await getCollections();
  const candidates = await socialConnections
    .find({
      workspaceId: new ObjectId(workspaceId),
      platform: campaign.channel === "facebook" ? "facebook" : "instagram",
      status: "connected",
    })
    .toArray();

  if (candidates.length === 0) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      `No connected ${campaign.channel} account found. Connect this account in Social Integrations.`,
      400
    );
  }

  if (campaign.targetAccountId) {
    const exact = candidates.find(
      (c) =>
        c.externalAccountId === campaign.targetAccountId ||
        c._id?.toHexString() === campaign.targetAccountId
    );
    if (exact) return exact;
  }

  return candidates[0];
}

export async function getCampaignAnalysis(
  workspaceId: string,
  campaignId: string,
  options?: {
    refresh?: boolean;
    fromOverride?: string;
    toOverride?: string;
    clientEmail?: string;
    graphFetch?: GraphFetchFn;
  }
): Promise<CampaignAnalysis> {
  const campaign = await getCampaignById(workspaceId, campaignId);
  if (!campaign) {
    throw new CampaignAnalysisServiceError(
      "not_found",
      "Campaign not found in this workspace.",
      404
    );
  }

  const startDay = options?.fromOverride || campaign.startDate;
  const endDay = options?.toOverride || campaign.endDate;
  const { fromIso, toIso, fromMs, toMs } = resolveCampaignUtcBounds(
    startDay,
    endDay
  );

  // Phase 2 Paid Campaigns (Meta FB/IG Ads Manager & LinkedIn Ad Analytics)
  if (campaign.campaignType === "paid") {
    const cacheKey = buildAnalysisCacheKey({
      workspaceId,
      campaignId: `${campaign.id}::paid`,
      from: fromIso.slice(0, 10),
      to: toIso.slice(0, 10),
    });

    const cached = getCachedCampaignAnalysis(cacheKey);
    if (cached) {
      if (!options?.refresh || !canForceRefreshCampaign(workspaceId, campaign.id)) {
        return cached;
      }
    } else if (options?.refresh) {
      canForceRefreshCampaign(workspaceId, campaign.id);
    }

    const paidDto = await analyzePaidCampaign({
      workspaceId,
      clientEmail: options?.clientEmail,
      campaign,
      fromDate: fromIso.slice(0, 10),
      toDate: toIso.slice(0, 10),
      graphFetch: options?.graphFetch,
    });
    if (paidDto.capabilities.paid) {
      setCachedCampaignAnalysis(cacheKey, paidDto);
    }
    return paidDto;
  }

  // LinkedIn organic -> live Company Page post sentiment via Community Management API
  if (campaign.channel === "linkedin") {
    try {
      const [liConn, liPages] = await Promise.all([
        linkedInStore.getConnectionByWorkspace(workspaceId, "community"),
        linkedInStore.getOrganizationPagesByWorkspace(workspaceId),
      ]);
      const targetPage =
        liPages.find(
          (p) =>
            (campaign.targetAccountName && p.name === campaign.targetAccountName) ||
            (campaign.targetAccountId && p.organizationId === campaign.targetAccountId)
        ) ?? liPages[0];

      if (!liConn || !targetPage) {
        return buildEmptyAnalysis(campaign, fromIso, toIso, {
          organic: false,
          paid: false,
          reason:
            "Connect a LinkedIn Company Page in Social Integrations to analyze organic LinkedIn campaigns.",
        });
      }

      const startMs = Date.parse(fromIso);
      const endMs = Date.parse(toIso);
      const spanDays =
        Number.isFinite(startMs) && Number.isFinite(endMs)
          ? Math.max(1, Math.ceil((endMs - startMs) / (24 * 60 * 60 * 1000)))
          : 30;
      const days: SentimentWindowDays =
        spanDays <= 7 ? 7 : spanDays <= 30 ? 30 : 90;

      const liResult = await getPageSentimentForClient({
        workspaceId,
        organizationId: targetPage.organizationId,
        days,
      });

      const posts: CampaignPostSummary[] = liResult.posts.map((p) => ({
        id: p.postUrn,
        type: "post",
        permalink: null,
        publishedAt: p.createdAt ?? fromIso,
        captionPreview: p.textPreview,
        metrics: {
          reach: null,
          likes: p.totalReactions,
          comments: p.total,
          shares: null,
          saves: null,
          views: null,
        },
        sentiment: {
          positive: p.positive,
          neutral: p.neutral,
          negative: p.negative,
        },
      }));

      const dayMap = new Map<
        string,
        { positive: number; neutral: number; negative: number }
      >();
      for (const p of liResult.posts) {
        const date = p.createdAt ? p.createdAt.slice(0, 10) : fromIso.slice(0, 10);
        const cur = dayMap.get(date) ?? { positive: 0, neutral: 0, negative: 0 };
        cur.positive += p.positive;
        cur.neutral += p.neutral;
        cur.negative += p.negative;
        dayMap.set(date, cur);
      }
      const byDay = Array.from(dayMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, counts]) => ({ date, ...counts }));

      const liAnalysis: CampaignAnalysis = {
        campaign: {
          id: campaign.id,
          name: campaign.name,
          channel: campaign.channel,
          type: campaign.campaignType,
          status: campaign.status,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          accountName: targetPage.name ?? campaign.targetAccountName ?? null,
        },
        range: { from: fromIso, to: toIso },
        fetchedAt: new Date().toISOString(),
        truncated: liResult.postsInWindow > liResult.postsAnalyzed,
        capabilities: { organic: true, paid: false },
        kpis: {
          reach: null,
          impressions: null,
          likes: liResult.totalReactions,
          comments: liResult.total,
          shares: null,
          saves: null,
          engagementRate: null,
          postsCount: liResult.postsAnalyzed,
        },
        posts,
        sentiment: {
          positive: liResult.positive,
          neutral: liResult.neutral,
          negative: liResult.negative,
          total: liResult.total,
          byDay,
          topPositive: [],
          topNegative: [],
          engine: "rule-based",
        },
      };

      const liCacheKey = buildAnalysisCacheKey({
        workspaceId,
        campaignId: campaign.id,
        from: fromIso.slice(0, 10),
        to: toIso.slice(0, 10),
      });
      setCachedCampaignAnalysis(liCacheKey, liAnalysis);
      return liAnalysis;
    } catch (err) {
      const reason =
        err instanceof LinkedInCommunityError
          ? err.message
          : "Unable to fetch LinkedIn Page sentiment right now.";
      return buildEmptyAnalysis(campaign, fromIso, toIso, {
        organic: false,
        paid: false,
        reason,
      });
    }
  }

  const cacheKey = buildAnalysisCacheKey({
    workspaceId,
    campaignId: campaign.id,
    from: fromIso.slice(0, 10),
    to: toIso.slice(0, 10),
  });

  const cached = getCachedCampaignAnalysis(cacheKey);
  if (cached) {
    if (!options?.refresh) {
      return cached;
    }
    // Enforce max 1 forced refresh per 30s per campaign
    if (!canForceRefreshCampaign(workspaceId, campaign.id)) {
      return cached;
    }
  } else if (options?.refresh) {
    canForceRefreshCampaign(workspaceId, campaign.id);
  }

  // Future date window: return empty state without error
  if (fromMs > Date.now()) {
    const futureEmpty = buildEmptyAnalysis(campaign, fromIso, toIso, {
      organic: true,
      paid: false,
      reason: "This campaign has not started yet.",
    });
    setCachedCampaignAnalysis(cacheKey, futureEmpty);
    return futureEmpty;
  }

  const connection = await resolveWorkspaceConnectionForCampaign(
    workspaceId,
    campaign
  );
  const accessToken = decryptSecret(connection.encryptedAccessToken);

  const fetched =
    campaign.channel === "instagram"
      ? await fetchInstagramCampaignData({
          igAccountId: connection.externalAccountId,
          host: (connection.authMethod === "instagram_login"
            ? "instagram"
            : "facebook") as MetaHost,
          accessToken,
          fromMs,
          toMs,
          graphFetch: options?.graphFetch,
        })
      : await fetchFacebookCampaignData({
          pageId: connection.externalAccountId,
          accessToken,
          fromMs,
          toMs,
          graphFetch: options?.graphFetch,
        });

  const { classified, engine } = await classifyComments(fetched.comments);
  const { summary: sentimentSummary, perPost } = aggregateSentiment(
    classified,
    engine
  );
  const kpis = aggregateKpis(fetched.posts);

  const posts: CampaignPostSummary[] = fetched.posts.map((p) => ({
    id: p.id,
    type: p.type,
    permalink: p.permalink,
    publishedAt: p.publishedAt,
    captionPreview: p.captionPreview,
    metrics: p.metrics,
    sentiment: perPost.get(p.id) ?? { positive: 0, neutral: 0, negative: 0 },
  }));

  const dto: CampaignAnalysis = {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      channel: campaign.channel,
      type: campaign.campaignType,
      status: campaign.status,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      accountName:
        connection.accountName || campaign.targetAccountName || null,
    },
    range: { from: fromIso.slice(0, 10), to: toIso.slice(0, 10) },
    fetchedAt: new Date().toISOString(),
    truncated: fetched.truncated,
    capabilities: {
      organic: true,
      paid: false,
    },
    kpis,
    ...(campaign.channel === "facebook" && fetched.reactions
      ? { reactions: fetched.reactions }
      : {}),
    posts,
    sentiment: sentimentSummary,
  };

  setCachedCampaignAnalysis(cacheKey, dto);
  return dto;
}

