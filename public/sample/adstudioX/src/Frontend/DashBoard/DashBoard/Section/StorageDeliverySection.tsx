"use client";

import React from "react";
import {
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { StorageSummaryResult } from "@/Backend/Storage/core/summary.service";
import type { DaysRange } from "./types";

interface StorageDeliverySectionProps {
  summary: StorageSummaryResult | null;
  days: DaysRange;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenStorage: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  mongodb: "MongoDB",
  s3: "AWS S3",
  dynamodb: "AWS DynamoDB",
  gcs: "Google Cloud Storage",
  firestore: "Google Firestore",
  drive: "Google Drive",
  "test-mongo": "Test MongoDB",
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StorageDeliverySection({
  summary,
  days,
  loading,
  error,
  onRetry,
  onOpenStorage,
}: StorageDeliverySectionProps) {
  const maxDayCount = Math.max(
    1,
    ...(summary?.byDay.map((d) => d.count) ?? [0])
  );

  return (
    <section
      aria-label="Storage Delivery"
      className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#141210]">
              Storage Delivery (Zero-Retention BYOS)
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Where your data is delivered and delivery counts for the last {days} days — no payloads stored or shown.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenStorage}
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Configure Storage →
        </button>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      ) : loading && !summary ? (
        <div className="space-y-3">
          <div className="h-24 rounded-xl bg-[#FFFBF7] animate-pulse" />
          <div className="h-32 rounded-xl bg-[#FFFBF7] animate-pulse" />
        </div>
      ) : !summary || !summary.connected ? (
        <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-6 text-center space-y-3">
          <Database className="w-6 h-6 text-[#EA580C] mx-auto" />
          <div>
            <p className="text-sm font-semibold text-[#141210]">
              No storage connected
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Connect MongoDB, AWS S3, Google Cloud Storage, or Google Drive to route drafts, sentiment scores, and reports directly to your own storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStorage}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            Connect BYOS Storage
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Destination Card + Summary Counts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wide text-stone-400 font-semibold">
                    Active Destination
                  </span>
                  <h3 className="text-sm font-semibold text-[#141210] mt-0.5">
                    {PROVIDER_LABELS[summary.provider ?? ""] ??
                      summary.provider ??
                      "BYOS Connector"}
                  </h3>
                  <p className="text-xs text-stone-600 font-mono mt-0.5 break-all">
                    {summary.destinationMasked || "Masked destination"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {summary.status}
                </span>
              </div>

              {Object.keys(summary.mapping).length > 0 && (
                <div className="pt-2 border-t border-orange-100 grid grid-cols-3 gap-2 text-[11px]">
                  {Object.entries(summary.mapping).map(([key, val]) => (
                    <div key={key} className="min-w-0">
                      <span className="text-stone-400 capitalize block text-[10px]">
                        {key}
                      </span>
                      <span className="font-mono text-[#141210] truncate block">
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-orange-100 flex items-center justify-between text-[11px] text-stone-500">
                <span>Last verified: {formatDateTime(summary.lastVerifiedAt)}</span>
                <span>Last write: {formatDateTime(summary.lastWriteAt)}</span>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4 flex flex-col justify-between gap-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-white border border-orange-100 p-3">
                  <span className="text-[11px] text-stone-500 block">
                    Drafts
                  </span>
                  <strong className="text-xl font-bold text-[#141210]">
                    {summary.totals.drafts}
                  </strong>
                </div>
                <div className="rounded-xl bg-white border border-orange-100 p-3">
                  <span className="text-[11px] text-stone-500 block">
                    Sentiment
                  </span>
                  <strong className="text-xl font-bold text-[#141210]">
                    {summary.totals.sentiment}
                  </strong>
                </div>
                <div className="rounded-xl bg-white border border-orange-100 p-3">
                  <span className="text-[11px] text-stone-500 block">
                    Reports
                  </span>
                  <strong className="text-xl font-bold text-[#EA580C]">
                    {summary.totals.reports}
                  </strong>
                </div>
              </div>

              {/* Mini Daily Delivery Bar Chart */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-stone-500 mb-2">
                  <span>Deliveries per day (Last {days} days)</span>
                  <span className="font-semibold text-[#141210]">
                    {summary.totals.total} total writes
                  </span>
                </div>
                {summary.byDay.length === 0 ? (
                  <div className="h-14 flex items-center justify-center text-[11px] text-stone-400 border border-dashed border-orange-200 rounded-xl">
                    No deliveries recorded in this period yet.
                  </div>
                ) : (
                  <div className="h-14 flex items-end gap-1.5 px-1">
                    {summary.byDay.slice(-14).map((d) => {
                      const pct = Math.max(
                        12,
                        Math.round((d.count / maxDayCount) * 100)
                      );
                      return (
                        <div
                          key={d.date}
                          title={`${d.date}: ${d.count} delivery(ies)`}
                          style={{ height: `${pct}%` }}
                          className="flex-1 rounded-t bg-gradient-to-t from-[#EA580C] to-[#FB923C] min-w-[6px]"
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Deliveries Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-orange-100 text-[11px] text-stone-500">
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Kind</th>
                  <th className="py-2 pr-3 font-semibold">Count</th>
                  <th className="py-2 pr-3 font-semibold">Provider</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Latency</th>
                  <th className="py-2 font-semibold">Error</th>
                </tr>
              </thead>
              <tbody>
                {summary.recent.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-5 text-center text-xs text-stone-400"
                    >
                      No recent delivery events recorded yet.
                    </td>
                  </tr>
                ) : (
                  summary.recent.slice(0, 8).map((item) => (
                    <tr
                      key={item.id}
                      className="border-b border-orange-50 last:border-0"
                    >
                      <td className="py-2.5 pr-3 text-stone-600 whitespace-nowrap">
                        {formatDateTime(item.timestamp)}
                      </td>
                      <td className="py-2.5 pr-3 capitalize font-medium text-[#141210]">
                        {item.kind}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-[#141210]">
                        {item.count}
                      </td>
                      <td className="py-2.5 pr-3 text-stone-600">
                        {PROVIDER_LABELS[item.provider] ?? item.provider}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            item.status === "success"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {item.status === "success" ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {item.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-stone-500">
                        {item.latencyMs !== null ? `${item.latencyMs}ms` : "—"}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-red-600">
                        {item.errorCode || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

