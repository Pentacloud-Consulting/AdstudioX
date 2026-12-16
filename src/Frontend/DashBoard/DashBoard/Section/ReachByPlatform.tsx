"use client";

import React from "react";
import { BarChart3 } from "lucide-react";
import type { ChannelBreakdownItem } from "./types";
import { formatCompactNumber } from "./utils";

interface ReachByPlatformProps {
  channelBreakdown: ChannelBreakdownItem[];
  filteredBreakdown: ChannelBreakdownItem[];
  breakdownTotal: number;
  loading: boolean;
  error?: string | null;
}

export default function ReachByPlatform({
  channelBreakdown,
  filteredBreakdown,
  breakdownTotal,
  loading,
  error = null,
}: ReachByPlatformProps) {
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = channelBreakdown.reduce<
    Array<ChannelBreakdownItem & { dashLen: number; offset: number }>
  >((acc, seg) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].offset - acc[acc.length - 1].dashLen : 0;
    const dashLen = (seg.pct / 100) * donutCircumference;
    acc.push({ ...seg, dashLen, offset: prevOffset });
    return acc;
  }, []);

  return (
    <div className="lg:col-span-5 rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#EA580C]" />
          <h2 className="text-base font-semibold text-[#141210]">
            Reach by Platform
          </h2>
        </div>
        <p className="text-xs text-stone-500 mt-0.5">
          Live distribution across Facebook, Instagram, and LinkedIn.
        </p>
      </div>

      {error ? (
        <div className="py-12 text-center text-xs text-red-600">{error}</div>
      ) : loading && filteredBreakdown.length === 0 ? (
        <div className="h-44 rounded-xl bg-[#FFFBF7] animate-pulse my-4" />
      ) : filteredBreakdown.length === 0 ? (
        <div className="py-12 text-center text-xs text-stone-400">
          No platform reach recorded yet.
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 my-auto py-4">
          <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
              <circle
                cx="80"
                cy="80"
                r={donutRadius}
                fill="none"
                stroke="#FFF7ED"
                strokeWidth="16"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.name}
                  cx="80"
                  cy="80"
                  r={donutRadius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${seg.dashLen} ${donutCircumference}`}
                  strokeDashoffset={seg.offset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-[#141210]">
                {loading ? "..." : formatCompactNumber(breakdownTotal)}
              </span>
              <span className="text-[11px] text-stone-400">Total Reach</span>
            </div>
          </div>

          <ul className="w-full space-y-2.5 text-xs">
            {filteredBreakdown.map((item) => (
              <li
                key={item.name}
                className="flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 text-stone-600 font-medium">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}</span>
                </span>
                <span className="flex items-center gap-3 tabular-nums">
                  <span className="font-semibold text-[#141210]">
                    {item.count}
                  </span>
                  <span className="text-stone-400 w-7 text-right">
                    {item.pct}%
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

