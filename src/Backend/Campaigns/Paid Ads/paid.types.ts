export type PaidAdObjective =
  | "OUTCOME_LEADS"
  | "OUTCOME_TRAFFIC"
  | "OUTCOME_AWARENESS"
  | "OUTCOME_ENGAGEMENT";

export type PaidCtaType =
  | "SIGN_UP"
  | "LEARN_MORE"
  | "GET_QUOTE"
  | "APPLY_NOW"
  | "CONTACT_US"
  | "SEND_MESSAGE";

export interface MetaAdAccountItem {
  id: string; // act_<id>
  accountId: string;
  name: string;
  currency: string;
  accountStatus: number;
  amountSpent: string;
}

export interface MetaLeadFormItem {
  id: string;
  name: string;
  status: string;
  leadsCount: number | null;
}

export interface LinkedInAdAccountOption {
  id: string;
  urn: string;
  name: string;
  currency: string;
  status: string;
}

export interface PaidCapabilitiesStatus {
  metaConnected: boolean;
  hasAdsRead: boolean;
  hasAdsManagement: boolean;
  hasLeadsRetrieval: boolean;
  linkedInConnected: boolean;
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

export interface LaunchMetaPaidAdInput {
  workspaceId: string;
  campaignId: string;
  adAccountId: string;
  adAccountName?: string;
  pageId: string;
  instagramActorId?: string;
  dailyBudget: number;
  currency?: string;
  adObjective: PaidAdObjective;
  mediaAssetId: string;
  primaryText: string;
  headline: string;
  ctaType: PaidCtaType;
  leadFormId?: string;
  leadFormName?: string;
  destinationUrl?: string;
  countryCode?: string;
  activateImmediately?: boolean;
}

export interface LaunchMetaPaidAdResult {
  adAccountId: string;
  remoteCampaignId: string;
  remoteAdSetId: string;
  remoteCreativeId: string;
  remoteAdId: string;
  remoteStatus: "ACTIVE" | "PAUSED";
}

export type PaidLeadStatus = "new" | "contacted" | "qualified" | "archived";

export interface LeadFormField {
  key: string;
  label: string;
  type: "text" | "email" | "tel";
  required: boolean;
}

export interface LeadFormRecord {
  id: string;
  workspaceId: string;
  campaignId?: string;
  campaignName?: string;
  channel: "facebook" | "instagram" | "linkedin";
  name: string;
  headline: string;
  description: string;
  mediaAssetId?: string;
  mediaPreviewUrl?: string;
  mediaKind?: "image" | "video" | "gif";
  fields: LeadFormField[];
  ctaLabel: string;
  privacyPolicyUrl?: string;
  thankYouMessage: string;
  metaFormId?: string;
  leadsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicLeadFormDto {
  id: string;
  name: string;
  headline: string;
  description: string;
  campaignName?: string;
  channel: "facebook" | "instagram" | "linkedin";
  mediaPreviewUrl?: string;
  mediaKind?: "image" | "video" | "gif";
  fields: LeadFormField[];
  ctaLabel: string;
  privacyPolicyUrl?: string;
  thankYouMessage: string;
}

export interface PaidLeadRecord {
  id: string;
  workspaceId: string;
  campaignId?: string;
  campaignName?: string;
  formId?: string;
  formName?: string;
  channel: "facebook" | "instagram" | "linkedin";
  source: "adstudiox_form" | "meta_leadgen";
  externalLeadId?: string;
  fullName: string;
  email: string;
  phone: string;
  answers: Record<string, string>;
  status: PaidLeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PaidLeadsOverview {
  totals: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    activeForms: number;
    totalPlannedBudget: number;
  };
  leads: PaidLeadRecord[];
  forms: LeadFormRecord[];
}

