"use client";

import React from "react";

export type SentimentTone = "positive" | "neutral" | "negative";

interface SentimentBadgeProps {
  tone: SentimentTone;
  count?: number;
  pct?: number;
}

const STYLES: Record<SentimentTone, { label: string; cls: string }> = {
  positive: {
    label: "Positive",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  neutral: {
    label: "Neutral",
    cls: "bg-stone-100 text-stone-700 border-stone-200",
  },
  negative: {
    label: "Negative",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export default function SentimentBadge({
  tone,
  count,
  pct,
}: SentimentBadgeProps) {
  const s = STYLES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${s.cls}`}
    >
      <span>{s.label}</span>
      {typeof count === "number" && (
        <span className="tabular-nums">{count}</span>
      )}
      {typeof pct === "number" && (
        <span className="tabular-nums opacity-75">({pct}%)</span>
      )}
    </span>
  );
}

