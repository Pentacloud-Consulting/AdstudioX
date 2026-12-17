"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, Info, RefreshCw } from "lucide-react";
import TopComments from "../Campaign Analysis/sections/TopComments";
import { EmptyState } from "../shared";
import { useCampaignsSentiment } from "./hooks/useCampaignsSentiment";
import SentimentByCampaign from "./sections/SentimentByCampaign";
import SentimentByChannel from "./sections/SentimentByChannel";
import SentimentsFilters, {
  type FilterCampaignOption,
} from "./sections/SentimentsFilters";
import SentimentsSummary from "./sections/SentimentsSummary";
import SentimentTrendChart from "./sections/SentimentTrendChart";
import type { SentimentsFilterState } from "./types/sentiments.types";

interface CampaignSentimentsPageProps {
  onBack?: () => void;
  onSelectCampaign: (campaignId: string) => void;
}

export default function CampaignSentimentsPage({
  onBack,
  onSelectCampaign,
}: CampaignSentimentsPageProps) {
  const [filters, setFilters] = useState<SentimentsFilterState>({
    channel: "all",
    from: "",
    to: "",
    campaignIds: [],
  });
  const [campaignOptions, setCampaignOptions] = useState<
    FilterCampaignOption[]
  >([]);

  useEffect(() => {
    fetch("/api/campaigns", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          res: {
            campaigns?: Array<{
              id: string;
              name: string;
              channel: "facebook" | "instagram" | "linkedin";
            }>;
          } | null
        ) => {
          if (res?.campaigns) {
            setCampaignOptions(
              res.campaigns.map((c) => ({
                id: c.id,
                name: c.name,
                channel: c.channel,
              }))
            );
          }
        }
      )
      .catch(() => {});
  }, []);

  const { data, loading, error, reload } = useCampaignsSentiment(filters);

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div className="space-y-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to All Campaigns
            </button>
          )}
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Campaign Sentiments
          </h1>
          <p className="text-sm text-stone-500">
            Cross-campaign comment sentiment breakdown across Organic Facebook, Instagram, and LinkedIn.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void reload()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#EA580C] ${
              loading ? "animate-spin" : ""
            }`}
          />
          <span>Refresh</span>
        </button>
      </header>

      <SentimentsFilters
        filters={filters}
        campaigns={campaignOptions}
        onChange={setFilters}
      />

      {loading ? (
        <div className="space-y-4">
          <div className="h-32 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse" />
          <div className="h-44 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse" />
        </div>
      ) : error ? (
        <EmptyState
          title="Could not load sentiments overview"
          description={error.message}
          actionLabel="Retry"
          onAction={() => void reload()}
        />
      ) : !data ? null : (
        <div className="space-y-6">
          <SentimentsSummary totals={data.totals} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SentimentByChannel rows={data.byChannel} />
            <SentimentTrendChart byDay={data.byDay} />
          </div>

          {data.byCampaign.length === 0 ? (
            <EmptyState
              title="No analyzed organic campaigns in this filter"
              description="Create an Organic Facebook, Instagram, or LinkedIn campaign, connect a LinkedIn Page, or adjust your channel/date filters above."
            />
          ) : (
            <SentimentByCampaign
              rows={data.byCampaign}
              onSelectCampaign={(id) => {
                if (!id.startsWith("linkedin-page:")) {
                  onSelectCampaign(id);
                }
              }}
            />
          )}

          <TopComments
            topPositive={data.topPositive}
            topNegative={data.topNegative}
          />

          {data.skipped.length > 0 && (
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#141210]">
                <Info className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Skipped Campaigns ({data.skipped.length})</span>
              </div>
              <ul className="space-y-1 text-stone-600">
                {data.skipped.map((sk) => (
                  <li key={sk.campaignId}>
                    <strong className="text-[#141210]">
                      {sk.name || sk.campaignId}:
                    </strong>{" "}
                    {sk.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

