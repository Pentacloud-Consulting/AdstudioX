"use client";

import { useCallback, useEffect, useState } from "react";
import type { UnifiedReportingSummary } from "@/Backend/Reporting/unified-reporting.service";
import type {
  DaysRange,
  OverviewCampaign,
  OverviewPublishBatch,
  OverviewScheduledPost,
  OverviewState,
} from "../types";
import { mapReportingErrorMessage } from "../utils";

export function useDashboardData(enabled: boolean, days: DaysRange) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overviewData, setOverviewData] = useState<OverviewState>({
    report: null,
    campaigns: [],
    publishedBatches: [],
    scheduledPosts: [],
    publishedCount: 0,
    scheduledCount: 0,
  });

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);

    try {
      const [reportRes, campaignsRes, historyRes, scheduledRes] =
        await Promise.all([
          fetch(`/api/reporting/unified?days=${days}`, { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/api/campaigns", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/api/publisher/history", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch("/api/publisher/scheduled", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

      const report =
        reportRes && typeof reportRes === "object" && "report" in reportRes
          ? (reportRes.report as UnifiedReportingSummary)
          : null;
      const campaigns = Array.isArray(campaignsRes?.campaigns)
        ? (campaignsRes.campaigns as OverviewCampaign[])
        : [];
      const publishedBatches = Array.isArray(historyRes?.batches)
        ? (historyRes.batches as OverviewPublishBatch[])
        : [];
      const scheduledPosts = Array.isArray(scheduledRes?.scheduled)
        ? (scheduledRes.scheduled as OverviewScheduledPost[])
        : [];

      setOverviewData({
        report,
        campaigns,
        publishedBatches,
        scheduledPosts,
        publishedCount: publishedBatches.length,
        scheduledCount: scheduledPosts.length,
      });
    } catch (err) {
      setError(mapReportingErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [enabled, days]);

  useEffect(() => {
    void load();
  }, [load]);

  return { overviewData, loading, error, reload: load };
}

