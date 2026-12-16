"use client";

import React from "react";
import { Download, Loader2 } from "lucide-react";
import type { DashboardNavId } from "@/Frontend/DashBoard/Components/Side Bar";
import type { ChannelBreakdownItem } from "./types";
import { formatCompactNumber } from "./utils";

interface ConnectedChannelsSummaryProps {
  channels: ChannelBreakdownItem[];
  loading: boolean;
  error?: string | null;
  onManageCampaigns: () => void;
  onOpenChannel: (navId: DashboardNavId) => void;
  storageConnected?: boolean;
  exportingLinkedIn?: boolean;
  exportFeedback?: string | null;
  onExportLinkedInReport?: () => void;
}

export default function ConnectedChannelsSummary({
  channels,
  loading,
  error = null,
  onManageCampaigns,
  onOpenChannel,
  storageConnected = false,
  exportingLinkedIn = false,
  exportFeedback = null,
  onExportLinkedInReport,
}: ConnectedChannelsSummaryProps) {
  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#141210]">
            Connected Channels &amp; Live Summary
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Real-time metrics pulled from your connected Meta and LinkedIn integrations.
          </p>
        </div>
        <button
          type="button"
          onClick={onManageCampaigns}
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Manage All Campaigns →
        </button>
      </div>

      {exportFeedback && (
        <div className="rounded-xl bg-[#FFF9F4] border border-orange-200 px-3.5 py-2 text-xs text-[#141210]">
          {exportFeedback}
        </div>
      )}

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
          {error}
        </div>
      ) : loading && channels.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse"
            />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
          No channels match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {channels.map((ch) => {
            const actuallyConnected = ch.connected && ch.accounts.length > 0;
            return (
              <div
                key={ch.key}
                className="rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ch.color }}
                      />
                      <h3 className="text-sm font-semibold text-[#141210]">
                        {ch.name}
                      </h3>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-1 truncate">
                      {ch.accounts.length > 0
                        ? ch.accounts.join(", ")
                        : "No account connected"}
                    </p>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                      actuallyConnected
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-stone-100 text-stone-500 border-stone-200"
                    }`}
                  >
                    {actuallyConnected ? "Connected" : "Offline"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-orange-100/80">
                  <div>
                    <span className="text-[10px] text-stone-400 block">
                      Reach / Views
                    </span>
                    <span className="font-semibold text-[#141210]">
                      {formatCompactNumber(ch.raw || ch.views)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-400 block">
                      Engagement
                    </span>
                    <span className="font-semibold text-[#141210]">
                      {formatCompactNumber(ch.engagement)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-400 block">
                      Followers
                    </span>
                    <span className="font-semibold text-[#141210]">
                      {formatCompactNumber(ch.followers)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-400 block">
                      Campaigns
                    </span>
                    <span className="font-semibold text-[#141210]">
                      {ch.campaigns}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onOpenChannel(ch.navId)}
                    className="w-full py-1.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-[11px] font-semibold text-[#EA580C] cursor-pointer transition-colors"
                  >
                    Open {ch.name} →
                  </button>

                  {ch.key === "linkedin" && onExportLinkedInReport && (
                    <button
                      type="button"
                      disabled={!storageConnected || !actuallyConnected || exportingLinkedIn}
                      onClick={onExportLinkedInReport}
                      title={
                        !storageConnected
                          ? "NO_CONNECTOR: Connect BYOS storage first to export reports."
                          : !actuallyConnected
                          ? "Connect a LinkedIn ad account first."
                          : "Export LinkedIn analytics report to your BYOS storage"
                      }
                      className="w-full py-1.5 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-[11px] font-semibold text-[#141210] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      {exportingLinkedIn ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#EA580C]" />
                      ) : (
                        <Download className="w-3 h-3 text-[#EA580C]" />
                      )}
                      <span>
                        {!storageConnected
                          ? "Export (No storage connected)"
                          : exportingLinkedIn
                          ? "Exporting..."
                          : "Export report to my storage"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

