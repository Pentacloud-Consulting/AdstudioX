"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import type { DaysRange } from "./types";
import type { DailyAnalyticsPoint } from "@/Backend/lib/linkedin/analytics";
import { formatCompactNumber } from "./utils";

interface LinkedInReportProps {
  days: DaysRange;
  daily: DailyAnalyticsPoint[];
  impressions: number;
  clicks: number;
  spend: number;
  currency: string | null;
  loading: boolean;
  error?: string | null;
}

export default function LinkedInReport({
  days,
  daily,
  impressions,
  clicks,
  spend,
  currency,
  loading,
  error = null,
}: LinkedInReportProps) {
  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#0A66C2]" />
          <h2 className="text-base font-semibold text-[#141210]">
            LinkedIn {days}-Day Report
          </h2>
        </div>
        <span className="text-xs text-stone-500">
          {daily.length} day(s) reported
        </span>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
          {error}
        </div>
      ) : loading ? (
        <div className="h-24 rounded-xl bg-[#FFFBF7] animate-pulse" />
      ) : daily.length === 0 ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-5 text-center text-xs text-stone-500">
          No LinkedIn ad analytics recorded for the last {days} days.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5">
            <span className="text-stone-500 block">Impressions</span>
            <strong className="text-lg font-bold text-[#141210]">
              {formatCompactNumber(impressions)}
            </strong>
          </div>
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5">
            <span className="text-stone-500 block">Clicks</span>
            <strong className="text-lg font-bold text-[#141210]">
              {formatCompactNumber(clicks)}
            </strong>
          </div>
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5">
            <span className="text-stone-500 block">Ad Spend</span>
            <strong className="text-lg font-bold text-[#EA580C]">
              {currency ?? "USD"} {spend.toFixed(2)}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}

