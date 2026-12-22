"use client";

import React from "react";
import { SentimentBadge, SentimentDonut } from "../../shared";
import type { SentimentsOverviewDto } from "../types/sentiments.types";

interface SentimentsSummaryProps {
  totals: SentimentsOverviewDto["totals"];
}

export default function SentimentsSummary({ totals }: SentimentsSummaryProps) {
  const pct = (v: number) =>
    totals.total > 0 ? Math.round((v / totals.total) * 100) : 0;

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 flex flex-col sm:flex-row items-center justify-between gap-6">
      <div className="flex items-center gap-6">
        <SentimentDonut
          positive={totals.positive}
          neutral={totals.neutral}
          negative={totals.negative}
        />
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-[#141210]">
            Overall Campaign Sentiment
          </h2>
          <p className="text-xs text-stone-500">
            Aggregated across {totals.total} redacted comments in active organic campaigns.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SentimentBadge
          tone="positive"
          count={totals.positive}
          pct={pct(totals.positive)}
        />
        <SentimentBadge
          tone="neutral"
          count={totals.neutral}
          pct={pct(totals.neutral)}
        />
        <SentimentBadge
          tone="negative"
          count={totals.negative}
          pct={pct(totals.negative)}
        />
      </div>
    </div>
  );
}

