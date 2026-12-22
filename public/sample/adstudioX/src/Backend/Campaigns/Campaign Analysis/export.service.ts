import {
  StorageError,
  storageRouter,
  type StoragePayload,
  type WriteMeta,
  type WriteResult,
} from "@/Backend/Storage/core";
import { getCampaignAnalysis } from "./analysis.service";
import {
  CampaignAnalysisServiceError,
  type CampaignAnalysis,
} from "./analysis.types";

export type AnalysisExportKind = "sentiment" | "report";

export interface AnalysisExportResult {
  ok: true;
  provider: string;
  writtenCount: number;
}

export interface StorageWriterLike {
  write: (
    workspaceId: string,
    kind: AnalysisExportKind,
    payload: StoragePayload,
    meta?: Partial<WriteMeta>
  ) => Promise<WriteResult>;
}

/**
 * Builds zero-retention aggregated payloads for BYOS storage export.
 * Never includes raw comment texts, topPositive/topNegative snippets, or commenter data.
 */
export function buildAggregatedExportPayload(
  analysis: CampaignAnalysis,
  kind: AnalysisExportKind
): StoragePayload {
  const base = {
    exportKind: `campaign_${kind}`,
    campaignId: analysis.campaign.id,
    campaignName: analysis.campaign.name,
    channel: analysis.campaign.channel,
    campaignType: analysis.campaign.type,
    from: analysis.range.from,
    to: analysis.range.to,
    fetchedAt: analysis.fetchedAt,
    truncated: analysis.truncated,
  };

  if (kind === "sentiment") {
    return {
      ...base,
      engine: analysis.sentiment.engine,
      totals: {
        positive: analysis.sentiment.positive,
        neutral: analysis.sentiment.neutral,
        negative: analysis.sentiment.negative,
        total: analysis.sentiment.total,
      },
      byDay: analysis.sentiment.byDay,
    };
  }

  return {
    ...base,
    kpis: analysis.kpis,
    ...(analysis.reactions ? { reactions: analysis.reactions } : {}),
    ...(analysis.paidMetrics
      ? {
          paidMetrics: {
            adAccountId: analysis.paidMetrics.adAccountId,
            currency: analysis.paidMetrics.currency,
            plannedBudget: analysis.paidMetrics.plannedBudget,
            spend: analysis.paidMetrics.spend,
            budgetRemaining: analysis.paidMetrics.budgetRemaining,
            impressions: analysis.paidMetrics.impressions,
            clicks: analysis.paidMetrics.clicks,
            ctr: analysis.paidMetrics.ctr,
            cpc: analysis.paidMetrics.cpc,
            cpm: analysis.paidMetrics.cpm,
            leads: analysis.paidMetrics.leads,
            costPerLead: analysis.paidMetrics.costPerLead,
            daily: analysis.paidMetrics.daily,
          },
        }
      : {}),
    sentimentTotals: {
      positive: analysis.sentiment.positive,
      neutral: analysis.sentiment.neutral,
      negative: analysis.sentiment.negative,
      total: analysis.sentiment.total,
    },
  };
}

export async function exportCampaignAnalysis(params: {
  workspaceId: string;
  storageOrgId: string;
  campaignId: string;
  kinds: AnalysisExportKind[];
  analysisOverride?: CampaignAnalysis;
  writer?: StorageWriterLike;
}): Promise<AnalysisExportResult> {
  const uniqueKinds = Array.from(new Set(params.kinds)).filter(
    (k): k is AnalysisExportKind => k === "sentiment" || k === "report"
  );

  if (uniqueKinds.length === 0) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "At least one export kind ('sentiment' or 'report') is required.",
      400
    );
  }

  const analysis =
    params.analysisOverride ??
    (await getCampaignAnalysis(params.workspaceId, params.campaignId));

  const writer = params.writer ?? storageRouter;
  const fromKey = analysis.range.from.slice(0, 10);
  const toKey = analysis.range.to.slice(0, 10);

  let provider = "storage";
  let writtenCount = 0;

  try {
    for (const kind of uniqueKinds) {
      const deterministicId = `${analysis.campaign.id}_${fromKey}_${toKey}`;
      const payload = buildAggregatedExportPayload(analysis, kind);
      const res = await writer.write(params.storageOrgId, kind, payload, {
        workspaceId: params.storageOrgId,
        id: deterministicId,
        timestamp: analysis.fetchedAt,
      });
      provider = res.provider;
      writtenCount += 1;
    }
  } catch (err) {
    if (err instanceof StorageError && err.code === "NO_CONNECTOR") {
      throw new CampaignAnalysisServiceError(
        "no_connection",
        "No BYOS storage connector is connected. Connect MongoDB, AWS S3, Google Cloud Storage, or Google Drive in Storage first.",
        400
      );
    }
    throw new CampaignAnalysisServiceError(
      "no_connection",
      err instanceof Error
        ? err.message
        : "Could not write campaign analysis to BYOS storage.",
      502
    );
  }

  return {
    ok: true,
    provider,
    writtenCount,
  };
}

