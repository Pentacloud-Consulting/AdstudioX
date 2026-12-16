"use client";

import React from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import type { CampaignAnalysisDto } from "../types/analysis.types";

interface AnalysisHeaderProps {
  campaign: CampaignAnalysisDto["campaign"] | null;
  fetchedAt?: string;
  truncated?: boolean;
  refreshing: boolean;
  onBack: () => void;
  onRefresh: () => void;
}

export default function AnalysisHeader({
  campaign,
  fetchedAt,
  truncated,
  refreshing,
  onBack,
  onRefresh,
}: AnalysisHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to All Campaigns
        </button>

        {campaign ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
                {campaign.name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold capitalize text-[#EA580C]">
                {campaign.channel}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-stone-200 text-[11px] font-medium capitalize text-stone-600">
                {campaign.type}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold capitalize text-emerald-700">
                {campaign.status}
              </span>
              {truncated && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                  Partial data (cap reached)
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500">
              {campaign.startDate} → {campaign.endDate} (UTC)
              {campaign.accountName ? ` · Account: ${campaign.accountName}` : ""}
              {fetchedAt
                ? ` · Last refreshed: ${new Date(fetchedAt).toLocaleTimeString()}`
                : ""}
            </p>
          </>
        ) : (
          <h1 className="text-2xl font-semibold text-[#141210]">
            Campaign Analysis
          </h1>
        )}
      </div>

      <button
        type="button"
        disabled={refreshing}
        onClick={onRefresh}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] disabled:opacity-50 cursor-pointer shrink-0"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 text-[#EA580C] ${
            refreshing ? "animate-spin" : ""
          }`}
        />
        <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
      </button>
    </header>
  );
}

