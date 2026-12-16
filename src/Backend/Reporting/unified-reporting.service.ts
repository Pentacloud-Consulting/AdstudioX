import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import {
  fetchFacebookPageAnalytics,
  fetchInstagramAccountAnalytics,
  type FacebookDashboardPayload,
  type InstagramDashboardPayload,
} from "@/Backend/Meta/analytics";
import { storageRouter } from "@/Backend/Storage/core";
import type { WriteResult } from "@/Backend/Storage/core/storage.types";
import {
  getAdAccountAnalyticsForClient,
  type AnalyticsDays,
  type DailyAnalyticsPoint,
} from "@/Backend/lib/linkedin/analytics";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

export interface UnifiedChannelMetrics {
  platform: "facebook" | "instagram" | "linkedin";
  connected: boolean;
  accountCount: number;
  accountNames: string[];
  impressionsOrViews: number;
  reach: number;
  engagement: number;
  clicks: number;
  followers: number;
  spend: number;
  currency: string | null;
  statusMessage?: string;
}

export interface UnifiedReportingSummary {
  workspaceId: string;
  days: AnalyticsDays;
  generatedAt: string;
  totals: {
    impressionsOrViews: number;
    reach: number;
    engagement: number;
    clicks: number;
    followers: number;
    spend: number;
    currency: string | null;
  };
  channels: {
    facebook: UnifiedChannelMetrics;
    instagram: UnifiedChannelMetrics;
    linkedin: UnifiedChannelMetrics;
  };
  linkedInDaily: DailyAnalyticsPoint[];
  warnings: string[];
}

export interface GetUnifiedReportParams {
  workspaceId: string;
  clientId: string;
  storageOrgId?: string;
  days?: AnalyticsDays;
  adAccountId?: string;
  exportToStorage?: boolean;
}

function emptyChannel(
  platform: "facebook" | "instagram" | "linkedin",
  statusMessage?: string
): UnifiedChannelMetrics {
  return {
    platform,
    connected: false,
    accountCount: 0,
    accountNames: [],
    impressionsOrViews: 0,
    reach: 0,
    engagement: 0,
    clicks: 0,
    followers: 0,
    spend: 0,
    currency: null,
    statusMessage,
  };
}

function num(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export async function getUnifiedCrossPlatformReport(
  params: GetUnifiedReportParams
): Promise<{
  report: UnifiedReportingSummary;
  storageWrite?: WriteResult;
}> {
  const days: AnalyticsDays = params.days ?? 30;
  const warnings: string[] = [];

  const fbChannel = emptyChannel("facebook");
  const igChannel = emptyChannel("instagram");
  const liChannel = emptyChannel("linkedin");
  let linkedInDaily: DailyAnalyticsPoint[] = [];

  // 1. Meta (Facebook + Instagram)
  if (isMongoConfigured() && ObjectId.isValid(params.workspaceId)) {
    try {
      const { socialConnections } = await getCollections();
      const connections = await socialConnections
        .find({
          workspaceId: new ObjectId(params.workspaceId),
          status: "connected",
          platform: { $in: ["facebook", "instagram"] },
        })
        .toArray();

      const fbConns = connections.filter((c) => c.platform === "facebook");
      const igConns = connections.filter((c) => c.platform === "instagram");

      const [fbResults, igResults] = await Promise.all([
        Promise.allSettled(
          fbConns.map((c) =>
            fetchFacebookPageAnalytics({
              workspaceId: params.workspaceId,
              connectionId: c._id!.toHexString(),
            })
          )
        ),
        Promise.allSettled(
          igConns.map((c) =>
            fetchInstagramAccountAnalytics({
              workspaceId: params.workspaceId,
              connectionId: c._id!.toHexString(),
            })
          )
        ),
      ]);

      if (fbConns.length > 0) {
        fbChannel.connected = true;
        fbChannel.accountCount = fbConns.length;
        fbChannel.accountNames = fbConns.map((c) => c.accountName);
      } else {
        fbChannel.statusMessage = "No Facebook Page connected.";
      }

      for (const res of fbResults) {
        if (res.status !== "fulfilled" || !("posts" in res.value)) {
          if (res.status === "rejected") {
            warnings.push(
              `Facebook analytics warning: ${
                res.reason instanceof Error ? res.reason.message : "Failed to load"
              }`
            );
          }
          continue;
        }
        const payload = res.value as FacebookDashboardPayload;
        fbChannel.followers +=
          num(payload.overview.totalFollowers) || num(payload.overview.totalLikes);
        for (const post of payload.posts) {
          fbChannel.impressionsOrViews +=
            num(post.metrics.impressions) || num(post.metrics.views);
          fbChannel.reach += num(post.metrics.reach);
          fbChannel.clicks += num(post.metrics.clicks);
          fbChannel.engagement +=
            num(post.metrics.totalEngagement) ||
            num(post.metrics.likesAndReactions) +
              num(post.metrics.comments) +
              num(post.metrics.shares);
        }
      }

      if (igConns.length > 0) {
        igChannel.connected = true;
        igChannel.accountCount = igConns.length;
        igChannel.accountNames = igConns.map((c) =>
          c.username ? `@${c.username}` : c.accountName
        );
      } else {
        igChannel.statusMessage = "No Instagram Business account connected.";
      }

      for (const res of igResults) {
        if (res.status !== "fulfilled" || !("posts" in res.value)) {
          if (res.status === "rejected") {
            warnings.push(
              `Instagram analytics warning: ${
                res.reason instanceof Error ? res.reason.message : "Failed to load"
              }`
            );
          }
          continue;
        }
        const payload = res.value as InstagramDashboardPayload;
        igChannel.followers += num(payload.overview.totalFollowers);
        for (const post of payload.posts) {
          igChannel.impressionsOrViews += num(post.metrics.views);
          igChannel.reach += num(post.metrics.reach);
          igChannel.engagement +=
            num(post.metrics.totalInteractions) ||
            num(post.metrics.likes) +
              num(post.metrics.comments) +
              num(post.metrics.shares) +
              num(post.metrics.saves);
        }
      }
    } catch (err) {
      warnings.push(
        `Meta reporting error: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    }
  } else {
    fbChannel.statusMessage = "Workspace database not configured.";
    igChannel.statusMessage = "Workspace database not configured.";
  }

  // 2. LinkedIn Ads Analytics
  try {
    const liConn = await linkedInStore.getConnectionByWorkspace(
      params.workspaceId,
      "ads"
    );
    if (!liConn) {
      liChannel.statusMessage = "No LinkedIn Ads account connected.";
    } else {
      const adAccounts = await linkedInStore.getAdAccountsByWorkspace(
        params.workspaceId
      );
      const targetAdAccountId =
        params.adAccountId?.trim() || adAccounts[0]?.accountId || "";
      liChannel.connected = true;
      liChannel.accountCount = adAccounts.length || (targetAdAccountId ? 1 : 0);
      liChannel.accountNames =
        adAccounts.length > 0
          ? adAccounts.map((a) => a.accountId)
          : targetAdAccountId
            ? [targetAdAccountId]
            : [];

      if (targetAdAccountId) {
        const liAnalytics = await getAdAccountAnalyticsForClient({
          workspaceId: params.workspaceId,
          adAccountId: targetAdAccountId,
          days,
        });
        liChannel.impressionsOrViews = liAnalytics.totals.impressions;
        liChannel.clicks = liAnalytics.totals.clicks;
        liChannel.spend = liAnalytics.totals.spend;
        liChannel.currency = liAnalytics.totals.currency;
        linkedInDaily = liAnalytics.daily;
      } else {
        liChannel.statusMessage = "Connected, but no LinkedIn Ad Account ID selected.";
      }
    }
  } catch (err) {
    warnings.push(
      `LinkedIn analytics warning: ${
        err instanceof Error ? err.message : "Failed to load"
      }`
    );
  }

  const generatedAt = new Date().toISOString();
  const report: UnifiedReportingSummary = {
    workspaceId: params.workspaceId,
    days,
    generatedAt,
    totals: {
      impressionsOrViews:
        fbChannel.impressionsOrViews +
        igChannel.impressionsOrViews +
        liChannel.impressionsOrViews,
      reach: fbChannel.reach + igChannel.reach,
      engagement: fbChannel.engagement + igChannel.engagement,
      clicks: fbChannel.clicks + igChannel.clicks + liChannel.clicks,
      followers: fbChannel.followers + igChannel.followers,
      spend: liChannel.spend,
      currency: liChannel.currency,
    },
    channels: {
      facebook: fbChannel,
      instagram: igChannel,
      linkedin: liChannel,
    },
    linkedInDaily,
    warnings,
  };

  let storageWrite: WriteResult | undefined;
  if (params.exportToStorage) {
    storageWrite = await storageRouter.write(
      params.storageOrgId || params.workspaceId,
      "report",
      report as unknown as Record<string, unknown>,
      {
        id: crypto.randomUUID(),
        timestamp: generatedAt,
      }
    );
  }

  return { report, storageWrite };
}

