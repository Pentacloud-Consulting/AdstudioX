"use client";

import React from "react";
import { useCampaignAnalysis } from "./hooks/useCampaignAnalysis";
import AnalysisHeader from "./sections/AnalysisHeader";
import {
  AnalysisErrorState,
  AnalysisLoadingSkeleton,
  AnalysisUnsupportedOrEmptyState,
} from "./sections/AnalysisStates";
import KpiSummary from "./sections/KpiSummary";
import PaidAdsTable from "./sections/PaidAdsTable";
import PaidDailyChart from "./sections/PaidDailyChart";
import PaidKpiSummary from "./sections/PaidKpiSummary";
import PostsTable from "./sections/PostsTable";
import ReactionsBreakdown from "./sections/ReactionsBreakdown";
import SentimentOverview from "./sections/SentimentOverview";
import SentimentTrend from "./sections/SentimentTrend";
import StorageExportCard from "./sections/StorageExportCard";
import TopComments from "./sections/TopComments";

interface CampaignAnalysisPageProps {
  campaignId: string;
  onBack: () => void;
  onOpenIntegration?: (channel: "fb" | "instagram" | "linkedin") => void;
  onOpenStorage?: () => void;
}

export default function CampaignAnalysisPage({
  campaignId,
  onBack,
  onOpenIntegration,
  onOpenStorage,
}: CampaignAnalysisPageProps) {
  const { data, loading, refreshing, error, reload, refresh } =
    useCampaignAnalysis(campaignId);

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <AnalysisHeader
        campaign={data?.campaign ?? null}
        fetchedAt={data?.fetchedAt}
        truncated={data?.truncated}
        refreshing={refreshing}
        onBack={onBack}
        onRefresh={() => void refresh()}
      />

      {loading ? (
        <AnalysisLoadingSkeleton />
      ) : error ? (
        <AnalysisErrorState
          error={error}
          channel={data?.campaign.channel}
          onRetry={() => void reload()}
          onOpenIntegration={onOpenIntegration}
        />
      ) : !data ? null : data.campaign.type === "paid" && data.capabilities.paid && data.paidMetrics ? (
        <div className="space-y-6">
          <PaidKpiSummary metrics={data.paidMetrics} />

          <PaidDailyChart
            daily={data.paidMetrics.daily}
            currency={data.paidMetrics.currency}
          />

          <PaidAdsTable
            ads={data.paidMetrics.ads}
            currency={data.paidMetrics.currency}
            leadFormName={data.paidMetrics.leadFormName}
          />

          <StorageExportCard
            campaignId={data.campaign.id}
            onOpenStorage={onOpenStorage}
          />
        </div>
      ) : !data.capabilities.organic ? (
        <AnalysisUnsupportedOrEmptyState
          title="Analysis Not Yet Available for This Campaign Type"
          description={
            data.capabilities.reason ||
            "Phase 1 supports Organic Facebook and Instagram campaigns."
          }
        />
      ) : (
        <div className="space-y-6">
          <KpiSummary channel={data.campaign.channel} kpis={data.kpis} />

          {data.campaign.channel === "facebook" && (
            <ReactionsBreakdown reactions={data.reactions} />
          )}

          {data.posts.length === 0 ? (
            <AnalysisUnsupportedOrEmptyState
              title={
                data.capabilities.reason ||
                "No posts published in this campaign range"
              }
              description={`No ${data.campaign.channel} posts or Reels were found between ${data.range.from} and ${data.range.to}.`}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <SentimentOverview sentiment={data.sentiment} />
                <SentimentTrend byDay={data.sentiment.byDay} />
              </div>

              <TopComments
                topPositive={data.sentiment.topPositive}
                topNegative={data.sentiment.topNegative}
              />

              <PostsTable
                channel={data.campaign.channel}
                posts={data.posts}
              />
            </>
          )}

          <StorageExportCard
            campaignId={data.campaign.id}
            onOpenStorage={onOpenStorage}
          />
        </div>
      )}
    </section>
  );
}

