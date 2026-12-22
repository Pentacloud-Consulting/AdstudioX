"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import type { KpiCardItem } from "./types";

interface KpiCardsProps {
  cards: KpiCardItem[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export default function KpiCards({
  cards,
  loading,
  error,
  onRetry,
}: KpiCardsProps) {
  if (error) {
    return (
      <div className="rounded-2xl bg-red-50 border border-red-200 px-5 py-4 flex items-center justify-between gap-3 text-xs text-red-700">
        <span>{error}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold hover:bg-red-100 cursor-pointer"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (loading && cards.length === 0) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl bg-white border border-orange-100 p-5 animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card) => {
        const IconComp = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl bg-white border border-orange-200/70 p-5 shadow-[0_6px_24px_-16px_rgba(234,88,12,0.14)] hover:border-orange-300 transition-all"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-stone-500">
                {card.label}
              </span>
              <span className="w-7 h-7 rounded-lg bg-[#FFF9F4] border border-orange-200/80 text-[#EA580C] flex items-center justify-center">
                <IconComp className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div>
                <span className="block text-2xl sm:text-3xl font-bold tracking-tight text-[#141210]">
                  {loading ? "..." : card.value}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EA580C] mt-1">
                  <ArrowUpRight className="w-3 h-3" />
                  <span className="text-stone-500 font-normal">
                    {card.subLabel}
                  </span>
                </span>
              </div>

              <div
                aria-hidden="true"
                className="flex items-end gap-[2.5px] h-7 pb-1"
              >
                {Array.from({ length: 16 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-[2px] h-5 rounded-full ${
                      idx < card.barsFilled ? "bg-[#EA580C]" : "bg-orange-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

