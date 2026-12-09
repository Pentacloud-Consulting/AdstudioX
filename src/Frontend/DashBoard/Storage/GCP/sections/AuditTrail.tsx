"use client";

import React from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
} from "lucide-react";
import type { GcpAuditLogEntry } from "../types/gcp.types";

interface AuditTrailProps {
  logs: GcpAuditLogEntry[];
  page: number;
  totalPages: number;
  total: number;
  loading: boolean;
  error: string | null;
  onPageChange: (page: number) => void;
  onReload: () => void;
}

const ACTION_LABELS: Record<GcpAuditLogEntry["action"], string> = {
  connect: "Connect",
  test: "Connection Check",
  disconnect: "Disconnect",
  write: "GCS Upload",
  paths_update: "Path Update",
  health_check: "Bucket Health",
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function AuditTrail({
  logs,
  page,
  totalPages,
  total,
  loading,
  error,
  onPageChange,
  onReload,
}: AuditTrailProps) {
  return (
    <section
      aria-label="GCP GCS audit trail"
      className="py-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
            <History className="w-3.5 h-3.5" />
            <span>Audit Trail</span>
          </span>
          <h2 className="text-base font-semibold text-[#141210] mt-1">
            Recent GCS Connector Events ({total})
          </h2>
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#EA580C]" : ""}`}
          />
          <span>Refresh Logs</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={onReload}
            className="underline font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 rounded-xl bg-[#FFFBF7] border border-orange-100 animate-pulse"
              />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-8 text-center">
            <p className="text-xs font-medium text-stone-500">
              No GCS events recorded yet. Run Verify Connection or connect a bucket to begin auditing.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-orange-100 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                <th className="py-2.5 pr-4">Timestamp</th>
                <th className="py-2.5 pr-4">Event</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Latency</th>
                <th className="py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/80">
              {logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#FFFBF7]/70 transition-colors">
                  <td className="py-3 pr-4 whitespace-nowrap text-stone-500 text-[11px]">
                    {formatDateTime(entry.createdAt)}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap font-semibold text-[#141210]">
                    {ACTION_LABELS[entry.action]}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        entry.status === "success"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      {entry.status === "success" ? "Success" : "Failed"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap text-stone-500">
                    {entry.latencyMs !== null ? `${entry.latencyMs} ms` : "—"}
                  </td>
                  <td className="py-3 text-stone-600 min-w-[240px]">
                    {entry.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="pt-4 mt-4 border-t border-orange-100 flex items-center justify-between text-xs text-stone-500">
          <span>
            Page <strong className="text-[#141210]">{page}</strong> of{" "}
            <strong className="text-[#141210]">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => onPageChange(page - 1)}
              aria-label="Previous logs page"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] text-[#141210] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => onPageChange(page + 1)}
              aria-label="Next logs page"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] text-[#141210] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
