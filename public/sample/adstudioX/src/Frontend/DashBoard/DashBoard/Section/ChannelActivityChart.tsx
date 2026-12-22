"use client";

import React, { useState } from "react";
import { BarChart3 } from "lucide-react";
import type { ActivitySeriesPoint, DaysRange } from "./types";
import { formatCompactNumber } from "./utils";

interface ChannelActivityChartProps {
  series: ActivitySeriesPoint[];
  isDailyLinkedIn: boolean;
  days: DaysRange;
  loading?: boolean;
  error?: string | null;
}

export default function ChannelActivityChart({
  series,
  isDailyLinkedIn,
  days,
  loading = false,
  error = null,
}: ChannelActivityChartProps) {
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number>(0);

  const safeHoveredIdx = Math.min(
    hoveredBarIdx,
    Math.max(0, series.length - 1)
  );
  const activePoint = series[safeHoveredIdx] ?? {
    date: "No data",
    views: 0,
    engaged: 0,
  };

  const maxBarValue = Math.max(
    1,
    ...series.map((d) => Math.max(d.views, d.engaged))
  );
  const linePoints = series
    .map((d, idx) => {
      const x = ((idx + 0.5) / Math.max(1, series.length)) * 100;
      const y = 100 - (d.engaged / maxBarValue) * 100;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <div className="lg:col-span-7 rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)]">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#141210]">
              Channel Activity
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            {isDailyLinkedIn
              ? `Daily impressions and clicks across the last ${days} days.`
              : "Live views and engagement across your connected channels."}
          </p>
        </div>

        <div className="flex items-center gap-4 text-[11px] font-medium text-stone-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
            Views
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-orange-300" />
            Engaged
          </span>
        </div>
      </div>

      {error ? (
        <div className="h-56 flex items-center justify-center text-xs text-red-600">
          {error}
        </div>
      ) : loading && series.length === 0 ? (
        <div className="h-56 rounded-xl bg-[#FFFBF7] animate-pulse" />
      ) : series.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-stone-400">
          No activity data recorded yet for this selection.
        </div>
      ) : (
        <>
          <div className="relative h-56 sm:h-64 pt-6 flex items-end justify-between gap-2 sm:gap-3 border-b border-orange-100 pb-2">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-10 rounded-xl bg-[#FFF9F4] border border-orange-200/85 px-3.5 py-2 shadow-sm text-xs">
              <div className="font-semibold text-[#141210]">
                {activePoint.date}
              </div>
              <div className="flex items-center gap-3 mt-0.5 text-[11px] text-stone-600">
                <span>
                  Views:{" "}
                  <strong className="text-[#EA580C]">
                    {formatCompactNumber(activePoint.views)}
                  </strong>
                </span>
                <span>
                  Engaged:{" "}
                  <strong className="text-[#141210]">
                    {formatCompactNumber(activePoint.engaged)}
                  </strong>
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-2 top-8 w-full h-[calc(100%-2.5rem)]"
            >
              <polyline
                fill="none"
                stroke="#FB923C"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
                points={linePoints}
              />
            </svg>

            {series.map((bar, idx) => {
              const isActive = idx === safeHoveredIdx;
              const heightPct =
                bar.views > 0
                  ? Math.max(8, Math.round((bar.views / maxBarValue) * 100))
                  : 4;
              return (
                <button
                  key={`${bar.date}-${idx}`}
                  type="button"
                  onMouseEnter={() => setHoveredBarIdx(idx)}
                  onFocus={() => setHoveredBarIdx(idx)}
                  onClick={() => setHoveredBarIdx(idx)}
                  aria-label={`${bar.date}: ${bar.views} views`}
                  className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                >
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full max-w-[32px] rounded-t-lg transition-all duration-200 relative ${
                      isActive
                        ? "bg-gradient-to-t from-[#EA580C] to-[#FB923C] shadow-[0_8px_18px_-4px_rgba(234,88,12,0.45)]"
                        : "bg-orange-100/80 group-hover:bg-orange-200/90"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#EA580C]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] text-stone-400 pt-2">
            {series.map((bar, idx) => (
              <span key={`${bar.date}-lbl-${idx}`} className="truncate">
                {bar.date}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

