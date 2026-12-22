"use client";

import React from "react";
import type { SentimentDayPoint } from "../types/analysis.types";

interface SentimentTrendProps {
  byDay: SentimentDayPoint[];
}

export default function SentimentTrend({ byDay }: SentimentTrendProps) {
  const maxTotal = Math.max(
    1,
    ...byDay.map((d) => d.positive + d.neutral + d.negative)
  );

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 flex flex-col justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold text-[#141210]">
          Daily Sentiment Trend
        </h2>
        <p className="text-[11px] text-stone-500 mt-0.5">
          Comment sentiment volume across campaign days.
        </p>
      </div>

      {byDay.length === 0 ? (
        <div className="h-36 rounded-xl bg-[#FFFBF7] border border-orange-100 flex items-center justify-center text-xs text-stone-400">
          No daily comment activity in this range yet.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-36 flex items-end gap-2 border-b border-orange-100 pb-2">
            {byDay.map((day) => {
              const sum = day.positive + day.neutral + day.negative;
              const heightPct = Math.max(10, Math.round((sum / maxTotal) * 100));
              const posH = sum > 0 ? (day.positive / sum) * 100 : 0;
              const neuH = sum > 0 ? (day.neutral / sum) * 100 : 0;
              const negH = Math.max(0, 100 - posH - neuH);

              return (
                <div
                  key={day.date}
                  title={`${day.date}: +${day.positive} / ${day.neutral} / -${day.negative}`}
                  className="flex-1 h-full flex flex-col justify-end items-center"
                >
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full max-w-[26px] rounded-t-lg overflow-hidden flex flex-col"
                  >
                    <span
                      style={{ height: `${posH}%` }}
                      className="bg-emerald-500 block"
                    />
                    <span
                      style={{ height: `${neuH}%` }}
                      className="bg-stone-400 block"
                    />
                    <span
                      style={{ height: `${negH}%` }}
                      className="bg-rose-500 block"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] text-stone-400">
            <span>{byDay[0]?.date}</span>
            {byDay.length > 1 && <span>{byDay[byDay.length - 1]?.date}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

