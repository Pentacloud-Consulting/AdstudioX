"use client";

import React, { useCallback, useEffect, useState } from "react";
import { History, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import type { CrmSyncHistoryRecord } from "@/Backend/CRM/crm.types";

interface CrmSyncHistoryCardProps {
  refreshKey: number;
}

function formatSyncTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CrmSyncHistoryCard({
  refreshKey,
}: CrmSyncHistoryCardProps): React.ReactElement {
  const [history, setHistory] = useState<CrmSyncHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/crm/history?limit=20", {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        history?: CrmSyncHistoryRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to load sync history.");
        return;
      }
      setError(null);
      setHistory(data.history || []);
    } catch {
      setError("Network error loading sync history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/history?limit=20", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            history?: CrmSyncHistoryRecord[];
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok) {
            setError(data.error || "Failed to load sync history.");
            return;
          }
          setError(null);
          setHistory(data.history || []);
        }
      )
      .catch(() => {
        if (active) setError("Network error loading sync history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  return (
    <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-sm font-bold text-[#141210]">
              Recent CRM Audience Syncs
            </h3>
          </div>
          <p className="text-[11px] text-stone-500 mt-0.5 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            Zero retention · Metadata &amp; counts only (no emails, names, or
            hashes stored).
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadHistory()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
          {error}
        </div>
      )}

      {loading && history.length === 0 ? (
        <div className="flex items-center gap-2 py-4 text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          <span>Loading sync history...</span>
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-orange-200 bg-white px-4 py-6 text-center text-stone-500">
          No CRM audience syncs yet. Run a sync above to see its delivery counts
          and remote Audience ID here.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-orange-200/70 bg-white">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-orange-100 bg-[#FFF9F4] text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                <th className="px-3 py-2.5">Audience</th>
                <th className="px-3 py-2.5">Route</th>
                <th className="px-3 py-2.5">Ad Account</th>
                <th className="px-3 py-2.5 text-right">Fetched</th>
                <th className="px-3 py-2.5 text-right">Hashed</th>
                <th className="px-3 py-2.5 text-right">Succeeded</th>
                <th className="px-3 py-2.5 text-right">Failed</th>
                <th className="px-3 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/80">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-orange-50/40">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-[#141210]">
                      {item.audienceName}
                    </p>
                    <p className="text-[10px] font-mono text-stone-500">
                      ID: {item.remoteAudienceId}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="capitalize font-medium text-stone-700">
                      {item.provider}
                    </span>
                    <span className="mx-1 text-stone-400">→</span>
                    <span className="capitalize font-semibold text-[#EA580C]">
                      {item.destination}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-stone-600 whitespace-nowrap">
                    {item.adAccountId}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-stone-700">
                    {item.fetchedCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-stone-700">
                    {item.validHashedCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                    {item.succeededCount}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold ${
                      item.failedCount > 0 ? "text-red-600" : "text-stone-400"
                    }`}
                  >
                    {item.failedCount}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-stone-500 whitespace-nowrap">
                    {formatSyncTime(item.syncedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

