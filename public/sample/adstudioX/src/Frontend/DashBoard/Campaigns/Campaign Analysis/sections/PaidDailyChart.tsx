"use client";

import React from "react";
import type { PaidDailyMetricPoint } from "../types/analysis.types";

interface PaidDailyChartProps {
  daily: PaidDailyMetricPoint[];
  currency: string;
}

export default function PaidDailyChart({
  daily,
  currency,
}: PaidDailyChartProps) {
  const maxSpend = Math.max(1, ...daily.map((d) => d.spend));

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#141210]">
            Daily Ad Spend &amp; Leads
          </h2>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Spend ({currency}) alongside daily clicks and leads captured in the campaign window.
          </p>
        </div>
      </div>

      {daily.length === 0 ? (
        <div className="h-36 rounded-xl bg-[#FFFBF7] border border-orange-100 flex items-center justify-center text-xs text-stone-400">
          No daily spend or delivery recorded in this campaign date range yet.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-40 flex items-end gap-2 border-b border-orange-100 pb-2">
            {daily.map((pt) => {
              const barHeight = Math.max(
                10,
                Math.round((pt.spend / maxSpend) * 100)
              );
              return (
                <div
                  key={pt.date}
                  title={`${pt.date} | Spend: ${currency} ${pt.spend.toFixed(
                    2
                  )} | Leads: ${pt.leads} | Clicks: ${pt.clicks}`}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1"
                >
                  {pt.leads > 0 && (
                    <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                      {pt.leads}L
                    </span>
                  )}
                  <div
                    style={{ height: `${barHeight}%` }}
                    className="w-full max-w-[28px] rounded-t-lg bg-gradient-to-t from-[#EA580C] to-[#FB923C]"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-stone-400">
            <span>{daily[0]?.date}</span>
            {daily.length > 1 && <span>{daily[daily.length - 1]?.date}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

