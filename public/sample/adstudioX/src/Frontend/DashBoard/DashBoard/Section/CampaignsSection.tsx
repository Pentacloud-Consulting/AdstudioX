"use client";

import React from "react";
import { Megaphone, RefreshCw } from "lucide-react";
import type { ActiveChannelFilter } from "@/Frontend/DashBoard/Components/ChannelTabBar";
import type { OverviewCampaign } from "./types";
import { formatCompactNumber } from "./utils";

interface CampaignsSectionProps {
  selectedChannel: ActiveChannelFilter;
  campaigns: OverviewCampaign[];
  channelReachByPlatform: Record<"facebook" | "instagram" | "linkedin", number>;
  channelEngagementByPlatform: Record<
    "facebook" | "instagram" | "linkedin",
    number
  >;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onManageCampaigns: () => void;
}

export default function CampaignsSection({
  selectedChannel,
  campaigns,
  channelReachByPlatform,
  channelEngagementByPlatform,
  loading,
  error,
  onRetry,
  onManageCampaigns,
}: CampaignsSectionProps) {
  const filtered = campaigns
    .filter((c) =>
      selectedChannel === "all" ? true : c.channel === selectedChannel
    )
    .slice(0, 8);

  return (
    <section
      aria-label="Campaigns"
      className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#141210]">
              Campaigns Overview
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Active and scheduled campaigns with channel reach and engagement.
          </p>
        </div>

        <button
          type="button"
          onClick={onManageCampaigns}
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Manage Campaigns →
        </button>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between text-xs text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      ) : loading && filtered.length === 0 ? (
        <div className="h-28 rounded-xl bg-[#FFFBF7] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
          No campaigns found for this channel yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-orange-100 text-[11px] text-stone-500">
                <th className="py-2 pr-3 font-semibold">Campaign</th>
                <th className="py-2 pr-3 font-semibold">Channel</th>
                <th className="py-2 pr-3 font-semibold">Channel Reach</th>
                <th className="py-2 pr-3 font-semibold">Channel Engagement</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-orange-50 last:border-0"
                >
                  <td className="py-2.5 pr-3 font-semibold text-[#141210]">
                    {c.name}
                  </td>
                  <td className="py-2.5 pr-3 capitalize text-stone-600">
                    {c.channel}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums text-[#141210]">
                    {formatCompactNumber(channelReachByPlatform[c.channel] ?? 0)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums text-[#141210]">
                    {formatCompactNumber(
                      channelEngagementByPlatform[c.channel] ?? 0
                    )}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                        c.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

