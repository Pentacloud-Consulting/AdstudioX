"use client";

import React from "react";
import { SentimentBadge, SentimentDonut } from "../../shared";
import type { CampaignSentimentSummary } from "../types/analysis.types";

interface SentimentOverviewProps {
  sentiment: CampaignSentimentSummary;
}

export default function SentimentOverview({
  sentiment,
}: SentimentOverviewProps) {
  const total = sentiment.total;
  const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 flex flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#141210]">
            Comment Sentiment Overview
          </h2>
          <p className="text-[11px] text-stone-500 mt-0.5">
            PII-redacted comments classified in memory (zero retention).
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[10px] font-semibold text-[#EA580C]">
          Engine: {sentiment.engine === "llm" ? "Multilingual LLM" : "Rule-Based Fallback"}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
        <SentimentDonut
          positive={sentiment.positive}
          neutral={sentiment.neutral}
          negative={sentiment.negative}
        />

        <div className="flex flex-col gap-2.5 w-full">
          <SentimentBadge
            tone="positive"
            count={sentiment.positive}
            pct={pct(sentiment.positive)}
          />
          <SentimentBadge
            tone="neutral"
            count={sentiment.neutral}
            pct={pct(sentiment.neutral)}
          />
          <SentimentBadge
            tone="negative"
            count={sentiment.negative}
            pct={pct(sentiment.negative)}
          />
        </div>
      </div>
    </div>
  );
}

