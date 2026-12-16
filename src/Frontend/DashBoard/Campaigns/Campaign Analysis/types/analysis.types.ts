export type AnalysisErrorCode =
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

export interface ApiErrorShape {
  code: AnalysisErrorCode;
  message: string;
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
  engine: "llm" | "rule-based";
}

export interface PaidDailyMetricPoint {
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
}

export interface PaidAdBreakdownRow {
  id: string;
  name: string;
  status: string;
  effectiveStatus?: string;
  spend: number | null;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  ctr: number | null;
  cpc: number | null;
  leads: number | null;
  costPerLead: number | null;
}

export interface PaidCampaignMetricsSummary {
  adAccountId: string | null;
  adAccountName: string | null;
  remoteCampaignId: string | null;
  remoteStatus: string | null;
  currency: string;
  plannedBudget: number;
  spend: number | null;
  budgetRemaining: number | null;
  budgetUtilizationPct: number | null;
  impressions: number | null;
  reach: number | null;
  clicks: number | null;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  leads: number | null;
  costPerLead: number | null;
  leadFormId?: string | null;
  leadFormName?: string | null;
  daily: PaidDailyMetricPoint[];
  ads: PaidAdBreakdownRow[];
  note?: string;
}

export interface CampaignAnalysisDto {
  campaign: {
    id: string;
    name: string;
    channel: "facebook" | "instagram" | "linkedin";
    type: "organic" | "paid";
    status: "active" | "inactive" | "scheduled" | "completed";
    startDate: string;
    endDate: string;
    accountName: string | null;
  };
  range: { from: string; to: string };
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

