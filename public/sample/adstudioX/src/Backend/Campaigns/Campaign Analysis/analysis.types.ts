import type {
  CampaignChannel,
  CampaignStatus,
  CampaignType,
} from "@/Backend/Campaigns/All Campaigns";
import type { PaidCampaignMetricsSummary } from "@/Backend/Campaigns/Paid Ads/paid.types";
import type { SentimentEngine } from "@/Backend/Campaigns/Sentiment";

export type CampaignAnalysisErrorCode =
  | "unauthorized"
  | "no_account"
  | "missing_permission"
  | "token_expired"
  | "rate_limited"
  | "timeout"
  | "unsupported_channel"
  | "unsupported_type"
  | "not_found"
  | "no_connection"
  | "classification_failed"
  | "validation_error";

export class CampaignAnalysisServiceError extends Error {
  readonly code: CampaignAnalysisErrorCode;
  readonly httpStatus: number;

  constructor(
    code: CampaignAnalysisErrorCode,
    message: string,
    httpStatus = 400
  ) {
    super(message);
    this.name = "CampaignAnalysisServiceError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface FacebookReactionsBreakdown {
  like: number;
  love: number;
  haha: number;
  wow: number;
  sad: number;
  angry: number;
}

export interface CampaignPostMetrics {
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  views: number | null;
}

export interface PostSentimentCounts {
  positive: number;
  neutral: number;
  negative: number;
}

export interface CampaignPostSummary {
  id: string;
  type: string;
  permalink: string | null;
  publishedAt: string;
  captionPreview: string;
  metrics: CampaignPostMetrics;
  sentiment: PostSentimentCounts;
}

export interface SentimentDayPoint {
  date: string;
  positive: number;
  neutral: number;
  negative: number;
}

export interface TopCommentSnippet {
  text: string;
  postId: string;
}

export interface CampaignKpis {
  reach: number | null;
  impressions: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  engagementRate: number | null;
  postsCount: number;
}

export interface CampaignSentimentSummary {
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  byDay: SentimentDayPoint[];
  topPositive: TopCommentSnippet[];
  topNegative: TopCommentSnippet[];
  engine: SentimentEngine;
}

export interface CampaignAnalysis {
  campaign: {
    id: string;
    name: string;
    channel: CampaignChannel;
    type: CampaignType;
    status: CampaignStatus;
    startDate: string;
    endDate: string;
    accountName: string | null;
  };
  range: {
    from: string;
    to: string;
  };
  fetchedAt: string;
  truncated: boolean;
  capabilities: {
    organic: boolean;
    paid: boolean;
    reason?: string;
  };
  kpis: CampaignKpis;
  reactions?: FacebookReactionsBreakdown;
  posts: CampaignPostSummary[];
  sentiment: CampaignSentimentSummary;
  paidMetrics?: PaidCampaignMetricsSummary;
}

export interface FetchedCommentItem {
  id: string;
  postId: string;
  text: string;
  publishedAt?: string;
}

export interface FetchedPostItem {
  id: string;
  type: string;
  permalink: string | null;
  publishedAt: string;
  captionPreview: string;
  metrics: CampaignPostMetrics;
  impressions?: number | null;
  reactions?: FacebookReactionsBreakdown;
}

export interface FetcherResult {
  posts: FetchedPostItem[];
  comments: FetchedCommentItem[];
  reactions?: FacebookReactionsBreakdown;
  truncated: boolean;
}

