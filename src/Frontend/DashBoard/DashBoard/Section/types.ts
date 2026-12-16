import type React from "react";
import type { DashboardNavId } from "@/Frontend/DashBoard/Components/Side Bar";
import type { UnifiedReportingSummary } from "@/Backend/Reporting/unified-reporting.service";

export type DaysRange = 7 | 30 | 90;

export interface SessionUser {
  email: string;
  name: string;
  role: string;
  company: string;
}

export interface OverviewCampaign {
  id: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
  status: string;
  startDate?: string;
  endDate?: string;
  targetAccountName?: string;
}

export interface OverviewPublishBatch {
  id: string;
  title?: string;
  content: string;
  platformScope: "facebook" | "instagram" | "both";
  status: string;
  createdAt: string;
}

export interface OverviewScheduledPost {
  id: string;
  title?: string;
  content: string;
  platformScope?: "facebook" | "instagram" | "both";
  status: string;
  scheduledFor: string;
}

export interface OverviewState {
  report: UnifiedReportingSummary | null;
  campaigns: OverviewCampaign[];
  publishedBatches: OverviewPublishBatch[];
  scheduledPosts: OverviewScheduledPost[];
  publishedCount: number;
  scheduledCount: number;
}

export interface MetaConnectionState {
  metaConnected: boolean;
  facebookConnected: boolean;
  instagramConnected: boolean;
}

export interface LinkedInAdAccountSummary {
  accountId: string;
  name: string;
  status: string;
  currency: string;
}

export interface LinkedInPageSummary {
  organizationId: string;
  urn: string;
  name: string;
}

export interface LinkedInStatusState {
  connected: boolean;
  adsConnected: boolean;
  communityConnected: boolean;
  adAccounts: LinkedInAdAccountSummary[];
  pages: LinkedInPageSummary[];
  storageConnected: boolean;
  storageProvider: string | null;
}

export interface KpiCardItem {
  label: string;
  value: string;
  subLabel: string;
  barsFilled: number;
  icon: React.ComponentType<{ className?: string }>;
}

export interface ChannelBreakdownItem {
  key: "facebook" | "instagram" | "linkedin";
  name: string;
  raw: number;
  count: string;
  pct: number;
  color: string;
  connected: boolean;
  accounts: string[];
  views: number;
  engagement: number;
  followers: number;
  campaigns: number;
  navId: DashboardNavId;
}

export interface ActivitySeriesPoint {
  date: string;
  views: number;
  engaged: number;
}

