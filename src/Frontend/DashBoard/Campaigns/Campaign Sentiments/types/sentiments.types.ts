import type {
  ApiErrorShape,
  SentimentDayPoint,
  TopCommentSnippet,
} from "../../Campaign Analysis/types/analysis.types";

export interface SentimentByCampaignRow {
  campaignId: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
  positive: number;
  neutral: number;
  negative: number;
  total: number;
}

export interface SentimentByChannelRow {
  channel: "facebook" | "instagram" | "linkedin";
  positive: number;
  neutral: number;
  negative: number;
  total: number;
}

export interface SkippedCampaignItem {
  campaignId: string;
  name?: string;
  reason: string;
}

export interface SentimentsOverviewDto {
  totals: {
    positive: number;
    neutral: number;
    negative: number;
    total: number;
  };
  byCampaign: SentimentByCampaignRow[];
  byChannel: SentimentByChannelRow[];
  byDay: SentimentDayPoint[];
  topPositive: TopCommentSnippet[];
  topNegative: TopCommentSnippet[];
  skipped: SkippedCampaignItem[];
}

export interface SentimentsFilterState {
  channel: "all" | "facebook" | "instagram" | "linkedin";
  from: string;
  to: string;
  campaignIds: string[];
}

export type { ApiErrorShape };

