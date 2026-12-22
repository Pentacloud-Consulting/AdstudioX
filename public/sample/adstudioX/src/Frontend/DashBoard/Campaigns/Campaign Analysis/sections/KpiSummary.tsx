"use client";

import React from "react";
import { Info } from "lucide-react";
import type { CampaignKpis } from "../types/analysis.types";

interface KpiSummaryProps {
  channel: "facebook" | "instagram" | "linkedin";
  kpis: CampaignKpis;
}

function fmtNum(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(Math.round(val));
}

function fmtPct(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return "—";
  return `${(rate * 100).toFixed(2)}%`;
}

export default function KpiSummary({ channel, kpis }: KpiSummaryProps) {
  const likesLabel = channel === "facebook" ? "Reactions" : "Likes";
  const impressionsLabel =
    channel === "instagram" ? "Views" : "Impressions / Views";

  const items = [
    { label: "Posts in Range", value: String(kpis.postsCount) },
    { label: "Reach", value: fmtNum(kpis.reach) },
    { label: impressionsLabel, value: fmtNum(kpis.impressions) },
    { label: likesLabel, value: fmtNum(kpis.likes) },
    { label: "Comments", value: fmtNum(kpis.comments) },
    { label: "Shares", value: fmtNum(kpis.shares) },
    { label: "Saves", value: fmtNum(kpis.saves) },
    { label: "Engagement Rate", value: fmtPct(kpis.engagementRate) },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
        <span className="font-semibold text-[#141210]">Campaign KPIs</span>
        <span
          title="Sentiment comes strictly from comment text classification, never from likes. Unavailable Meta metrics are shown as —."
          className="inline-flex items-center gap-1 text-[11px] text-stone-500"
        >
          <Info className="w-3.5 h-3.5 text-[#EA580C]" />
          Sentiment is derived from comments; &ldquo;—&rdquo; indicates metric unavailable from Meta.
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-3.5"
          >
            <span className="text-[11px] text-stone-500 block truncate">
              {item.label}
            </span>
            <strong className="text-lg font-bold text-[#141210] mt-1 block tabular-nums">
              {item.value}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

