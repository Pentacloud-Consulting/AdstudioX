import type { CampaignChannel } from "@/Backend/Campaigns/All Campaigns";
import type {
  SentimentDayPoint,
  TopCommentSnippet,
} from "@/Backend/Campaigns/Campaign Analysis";

export interface SentimentByCampaignRow {
  campaignId: string;
  name: string;
  channel: CampaignChannel;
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

export interface SentimentsOverview {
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

