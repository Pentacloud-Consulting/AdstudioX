import crypto from "crypto";
import { getAdAccountAnalyticsForClient } from "../lib/linkedin/analytics";
import { resolveClientStorageKey } from "../lib/linkedin/client-storage";
import { storageRouter } from "../Storage/core";

export interface ExportLinkedInReportParams {
  workspaceId: string;
  adAccountId: string | number;
  days: 7 | 30 | 90;
}

export async function exportLinkedInReportToStorage(
  params: ExportLinkedInReportParams
) {
  const analytics = await getAdAccountAnalyticsForClient({
    workspaceId: params.workspaceId,
    adAccountId: params.adAccountId,
    days: params.days,
  });
  const fetchedAt = new Date().toISOString();
  const report = {
    platform: "linkedin",
    adAccountId: String(params.adAccountId),
    range: `${params.days}d`,
    metrics: {
      impressions: analytics.totals.impressions,
      clicks: analytics.totals.clicks,
      spend: analytics.totals.spend,
      currency: analytics.totals.currency,
    },
    fetchedAt,
    workspaceId: params.workspaceId,
  };
  const writeResult = await storageRouter.write(
    await resolveClientStorageKey(params.workspaceId),
    "report",
    report,
    {
      id: crypto.randomUUID(),
      timestamp: fetchedAt,
    }
  );

  return { report, writeResult };
}
