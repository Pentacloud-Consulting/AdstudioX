"use client";

import { useCallback, useEffect, useState } from "react";
import type { StorageSummaryResult } from "@/Backend/Storage/core/summary.service";
import type { DaysRange } from "../types";

export function useStorageSummary(enabled: boolean, days: DaysRange) {
  const [summary, setSummary] = useState<StorageSummaryResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/storage/summary?days=${days}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string } & Partial<StorageSummaryResult>;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not load storage delivery summary.");
      }
      setSummary({
        connected: Boolean(data.connected),
        provider: data.provider ?? null,
        destinationMasked: data.destinationMasked ?? null,
        mapping: data.mapping ?? {},
        status: data.status ?? "not_connected",
        lastVerifiedAt: data.lastVerifiedAt ?? null,
        lastWriteAt: data.lastWriteAt ?? null,
        totals: data.totals ?? { drafts: 0, sentiment: 0, reports: 0, total: 0 },
        byDay: Array.isArray(data.byDay) ? data.byDay : [],
        recent: Array.isArray(data.recent) ? data.recent : [],
        activity: Array.isArray(data.activity) ? data.activity : [],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load storage delivery summary."
      );
    } finally {
      setLoading(false);
    }
  }, [enabled, days]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { summary, loading, error, reload };
}

