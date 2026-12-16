"use client";

import React from "react";
import type { SentimentByChannelRow } from "../types/sentiments.types";

interface SentimentByChannelProps {
  rows: SentimentByChannelRow[];
}

export default function SentimentByChannel({ rows }: SentimentByChannelProps) {
  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-[#141210]">
        Sentiment by Channel
      </h2>

      <div className="space-y-3">
        {rows.map((row) => {
          const posPct =
            row.total > 0 ? Math.round((row.positive / row.total) * 100) : 0;
          const neuPct =
            row.total > 0 ? Math.round((row.neutral / row.total) * 100) : 0;
          const negPct = Math.max(0, 100 - posPct - neuPct);

          return (
            <div
              key={row.channel}
              className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold capitalize text-[#141210]">
                  {row.channel}
                </span>
                <span className="text-stone-500 tabular-nums">
                  {row.total} comments (+{row.positive} / {row.neutral} / -
                  {row.negative})
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-stone-100">
                {row.total > 0 && (
                  <>
                    <span
                      style={{ width: `${posPct}%` }}
                      className="bg-emerald-500"
                    />
                    <span
                      style={{ width: `${neuPct}%` }}
                      className="bg-stone-400"
                    />
                    <span
                      style={{ width: `${negPct}%` }}
                      className="bg-rose-500"
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

