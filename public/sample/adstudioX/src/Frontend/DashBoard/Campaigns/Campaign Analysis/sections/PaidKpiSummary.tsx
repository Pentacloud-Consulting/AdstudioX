"use client";

import React from "react";
import { Info } from "lucide-react";
import type { PaidCampaignMetricsSummary } from "../types/analysis.types";

interface PaidKpiSummaryProps {
  metrics: PaidCampaignMetricsSummary;
}

function fmtMoney(val: number | null, currency: string): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return `${currency} ${val.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCount(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(Math.round(val));
}

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return `${val.toFixed(2)}%`;
}

export default function PaidKpiSummary({ metrics }: PaidKpiSummaryProps) {
  const ccy = metrics.currency || "USD";
  const utilizationClamped = Math.min(
    100,
    Math.max(0, metrics.budgetUtilizationPct ?? 0)
  );

  const cards = [
    {
      label: "Total Spend",
      value: fmtMoney(metrics.spend, ccy),
      highlight: true,
    },
    {
      label: "Planned Budget",
      value:
        metrics.plannedBudget > 0
          ? fmtMoney(metrics.plannedBudget, ccy)
          : "—",
    },
    {
      label: "Leads Generated",
      value: fmtCount(metrics.leads),
      highlight: true,
    },
    {
      label: "Cost Per Lead (CPL)",
      value: fmtMoney(metrics.costPerLead, ccy),
    },
    { label: "Impressions", value: fmtCount(metrics.impressions) },
    { label: "Reach", value: fmtCount(metrics.reach) },
    { label: "Link Clicks", value: fmtCount(metrics.clicks) },
    { label: "CTR", value: fmtPct(metrics.ctr) },
    { label: "CPC", value: fmtMoney(metrics.cpc, ccy) },
    { label: "CPM", value: fmtMoney(metrics.cpm, ccy) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <span className="font-semibold text-[#141210]">
          Paid Ad Performance &amp; Lead Attribution
        </span>
        {metrics.note && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-stone-600">
            <Info className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
            {metrics.note}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map((item) => (
          <div
            key={item.label}
            className={`rounded-2xl border p-3.5 ${
              item.highlight
                ? "bg-[#FFF9F4] border-orange-200"
                : "bg-[#FFFBF7] border-orange-100"
            }`}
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

      {metrics.plannedBudget > 0 && metrics.spend !== null && (
        <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#141210]">
              Budget Utilization ({metrics.budgetUtilizationPct ?? 0}%)
            </span>
            <span className="text-stone-600 tabular-nums">
              Remaining:{" "}
              <strong className="text-[#141210]">
                {fmtMoney(metrics.budgetRemaining, ccy)}
              </strong>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-orange-100 overflow-hidden">
            <div
              style={{ width: `${utilizationClamped}%` }}
              className="h-full bg-gradient-to-r from-[#EA580C] to-[#F97316]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

