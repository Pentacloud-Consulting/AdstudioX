"use client";

import React from "react";
import { Activity, RefreshCw } from "lucide-react";
import type { StorageActivityItem } from "@/Backend/Storage/core/summary.service";

interface RecentActivityProps {
  events: StorageActivityItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function RecentActivity({
  events,
  loading,
  error,
  onRetry,
}: RecentActivityProps) {
  return (
    <section
      aria-label="Recent Activity"
      className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#141210]">
              Recent Storage Activity
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Latest connect, disconnect, verify, write, and export audit events (metadata only).
          </p>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between text-xs text-red-700">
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
      ) : loading && events.length === 0 ? (
        <div className="h-24 rounded-xl bg-[#FFFBF7] animate-pulse" />
      ) : events.length === 0 ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
          No recent storage audit events recorded yet.
        </div>
      ) : (
        <div className="divide-y divide-orange-100">
          {events.slice(0, 10).map((ev) => (
            <div
              key={ev.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-full bg-[#FFF4EA] border border-orange-200 text-[10px] font-semibold uppercase text-[#EA580C]">
                  {ev.action}
                </span>
                <span className="font-medium text-[#141210] capitalize">
                  {ev.provider}
                </span>
                {ev.errorCode && (
                  <span className="font-mono text-[11px] text-red-600">
                    ({ev.errorCode})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-[10px] font-semibold capitalize ${
                    ev.status === "success" ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {ev.status}
                </span>
                <span className="text-stone-400">
                  {new Date(ev.timestamp).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

