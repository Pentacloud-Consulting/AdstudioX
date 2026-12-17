import {
  listCampaigns,
  type CampaignRecord,
} from "@/Backend/Campaigns/All Campaigns";
import {
  CampaignAnalysisServiceError,
  getCampaignAnalysis,
  type CampaignAnalysis,
  type SentimentDayPoint,
  type TopCommentSnippet,
} from "@/Backend/Campaigns/Campaign Analysis";
import { getPageSentimentForClient } from "@/Backend/lib/linkedin/sentiment";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import type {
  SentimentByCampaignRow,
  SentimentByChannelRow,
  SentimentsOverview,
  SkippedCampaignItem,
} from "./sentiments.types";

const MAX_CAMPAIGNS = 10;
const CONCURRENCY = 3;

export async function getSentimentsOverview(
  workspaceId: string,
  filters?: {
    channel?: "all" | "facebook" | "instagram" | "linkedin";
    from?: string;
    to?: string;
    campaignIds?: string[];
  }
): Promise<SentimentsOverview> {
  const allCampaigns = await listCampaigns({
    workspaceId,
    channel:
      filters?.channel && filters.channel !== "all" ? filters.channel : "all",
  });

  const idSet =
    filters?.campaignIds && filters.campaignIds.length > 0
      ? new Set(filters.campaignIds)
      : null;

  const matching = allCampaigns.filter((c) => {
    if (idSet && !idSet.has(c.id)) return false;
    // If date window filter is set, keep campaigns whose date range overlaps [from, to]
    if (filters?.from && c.endDate && c.endDate.slice(0, 10) < filters.from) {
      return false;
    }
    if (filters?.to && c.startDate && c.startDate.slice(0, 10) > filters.to) {
      return false;
    }
    return true;
  });

  const skipped: SkippedCampaignItem[] = [];
  const toAnalyze: CampaignRecord[] = [];

  for (const camp of matching) {
    if (camp.campaignType === "paid") {
      skipped.push({
        campaignId: camp.id,
        name: camp.name,
        reason: "Paid campaign sentiment analysis comes in Phase 2.",
      });
      continue;
    }
    if (toAnalyze.length >= MAX_CAMPAIGNS) {
      skipped.push({
        campaignId: camp.id,
        name: camp.name,
        reason: `Skipped because overview analyzes up to ${MAX_CAMPAIGNS} campaigns at a time.`,
      });
      continue;
    }
    toAnalyze.push(camp);
  }

  const analyses: CampaignAnalysis[] = [];
  let cursor = 0;

  const workers = Array.from(
    { length: Math.min(CONCURRENCY, toAnalyze.length) },
    async () => {
      while (cursor < toAnalyze.length) {
        const camp = toAnalyze[cursor++];
        try {
          const fromBound =
            filters?.from && filters.from > camp.startDate.slice(0, 10)
              ? filters.from
              : camp.startDate.slice(0, 10);
          const toBound =
            filters?.to && filters.to < camp.endDate.slice(0, 10)
              ? filters.to
              : camp.endDate.slice(0, 10);

          const res = await getCampaignAnalysis(workspaceId, camp.id, {
            fromOverride: fromBound,
            toOverride: toBound,
          });
          if (!res.capabilities.organic) {
            skipped.push({
              campaignId: camp.id,
              name: camp.name,
              reason:
                res.capabilities.reason ||
                "Unsupported campaign type or channel.",
            });
          } else {
            analyses.push(res);
          }
        } catch (err) {
          skipped.push({
            campaignId: camp.id,
            name: camp.name,
            reason:
              err instanceof CampaignAnalysisServiceError
                ? err.message
                : "Could not load campaign comments.",
          });
        }
      }
    }
  );

  await Promise.all(workers);

  let totalPos = 0;
  let totalNeu = 0;
  let totalNeg = 0;

  const byCampaign: SentimentByCampaignRow[] = [];
  const channelMap = new Map<
    "facebook" | "instagram" | "linkedin",
    SentimentByChannelRow
  >([
    [
      "facebook",
      { channel: "facebook", positive: 0, neutral: 0, negative: 0, total: 0 },
    ],
    [
      "instagram",
      { channel: "instagram", positive: 0, neutral: 0, negative: 0, total: 0 },
    ],
    [
      "linkedin",
      { channel: "linkedin", positive: 0, neutral: 0, negative: 0, total: 0 },
    ],
  ]);
  const byDayMap = new Map<string, SentimentDayPoint>();
  const topPositive: TopCommentSnippet[] = [];
  const topNegative: TopCommentSnippet[] = [];

  for (const item of analyses) {
    const s = item.sentiment;
    totalPos += s.positive;
    totalNeu += s.neutral;
    totalNeg += s.negative;

    byCampaign.push({
      campaignId: item.campaign.id,
      name: item.campaign.name,
      channel: item.campaign.channel,
      positive: s.positive,
      neutral: s.neutral,
      negative: s.negative,
      total: s.total,
    });

    if (
      item.campaign.channel === "facebook" ||
      item.campaign.channel === "instagram" ||
      item.campaign.channel === "linkedin"
    ) {
      const chRow = channelMap.get(item.campaign.channel)!;
      chRow.positive += s.positive;
      chRow.neutral += s.neutral;
      chRow.negative += s.negative;
      chRow.total += s.total;
    }

    for (const dayPt of s.byDay) {
      const existing = byDayMap.get(dayPt.date) ?? {
        date: dayPt.date,
        positive: 0,
        neutral: 0,
        negative: 0,
      };
      existing.positive += dayPt.positive;
      existing.neutral += dayPt.neutral;
      existing.negative += dayPt.negative;
      byDayMap.set(dayPt.date, existing);
    }

    for (const tp of s.topPositive) {
      if (topPositive.length < 6) topPositive.push(tp);
    }
    for (const tn of s.topNegative) {
      if (topNegative.length < 6) topNegative.push(tn);
    }
  }

  // Include connected LinkedIn Page sentiment even when no LinkedIn organic campaign exists yet
  const shouldIncludeLinkedInPage =
    (!filters?.channel ||
      filters.channel === "all" ||
      filters.channel === "linkedin") &&
    !idSet &&
    !analyses.some((a) => a.campaign.channel === "linkedin");

  if (shouldIncludeLinkedInPage) {
    try {
      const [commConn, pages] = await Promise.all([
        linkedInStore.getConnectionByWorkspace(workspaceId, "community"),
        linkedInStore.getOrganizationPagesByWorkspace(workspaceId),
      ]);
      if (commConn?.status === "connected" && pages.length > 0) {
        const liPage = pages[0];
        const liSent = await getPageSentimentForClient({
          workspaceId,
          organizationId: liPage.organizationId,
          days: 30,
        });
        totalPos += liSent.positive;
        totalNeu += liSent.neutral;
        totalNeg += liSent.negative;

        const liCh = channelMap.get("linkedin")!;
        liCh.positive += liSent.positive;
        liCh.neutral += liSent.neutral;
        liCh.negative += liSent.negative;
        liCh.total += liSent.total;

        byCampaign.push({
          campaignId: `linkedin-page:${liPage.organizationId}`,
          name: `${liPage.name} (LinkedIn Page)`,
          channel: "linkedin",
          positive: liSent.positive,
          neutral: liSent.neutral,
          negative: liSent.negative,
          total: liSent.total,
        });

        for (const p of liSent.posts) {
          const day = (p.createdAt || "").slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
          const existing = byDayMap.get(day) ?? {
            date: day,
            positive: 0,
            neutral: 0,
            negative: 0,
          };
          existing.positive += p.positive;
          existing.neutral += p.neutral;
          existing.negative += p.negative;
          byDayMap.set(day, existing);
        }
      }
    } catch {
      // Best-effort: keep Meta campaign sentiments intact if LinkedIn Page fetch fails
    }
  }

  return {
    totals: {
      positive: totalPos,
      neutral: totalNeu,
      negative: totalNeg,
      total: totalPos + totalNeu + totalNeg,
    },
    byCampaign: byCampaign.sort((a, b) => b.total - a.total),
    byChannel: Array.from(channelMap.values()).filter((ch) =>
      filters?.channel && filters.channel !== "all"
        ? ch.channel === filters.channel
        : true
    ),
    byDay: Array.from(byDayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    topPositive,
    topNegative,
    skipped,
  };
}

