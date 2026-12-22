"use client";

import React from "react";
import { Calendar, Plus } from "lucide-react";
import type { DaysRange } from "./types";

interface DashboardHeaderProps {
  userName: string;
  days: DaysRange;
  onCycleDays: () => void;
  onConnectChannel: () => void;
}

export default function DashboardHeader({
  userName,
  days,
  onCycleDays,
  onConnectChannel,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#141210]">
          Welcome back, {userName}
        </h1>
        <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
          Here&apos;s what&apos;s happening across your connected social channels today.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onCycleDays}
          title="Switch reporting window (7, 30, or 90 days)"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-orange-200/80 text-xs font-medium text-[#141210] hover:border-[#EA580C] transition-colors cursor-pointer"
        >
          <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>Last {days} days</span>
        </button>

        <button
          type="button"
          onClick={onConnectChannel}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Connect Channel</span>
        </button>
      </div>
    </div>
  );
}

