export type PaidLeadStatus = "new" | "contacted" | "qualified" | "archived";

export interface LeadFormFieldDto {
  key: string;
  label: string;
  type: "text" | "email" | "tel";
  required: boolean;
}

export interface LeadFormDto {
  id: string;
  campaignId?: string;
  campaignName?: string;
  channel: "facebook" | "instagram" | "linkedin";
  name: string;
  headline: string;
  description: string;
  mediaAssetId?: string;
  mediaPreviewUrl?: string;
  mediaKind?: "image" | "video" | "gif";
  fields: LeadFormFieldDto[];
  ctaLabel: string;
  privacyPolicyUrl?: string;
  thankYouMessage: string;
  metaFormId?: string;
  leadsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaidLeadDto {
  id: string;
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

export interface PaidLeadsOverviewDto {
  totals: {
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    activeForms: number;
    totalPlannedBudget: number;
  };
  leads: PaidLeadDto[];
  forms: LeadFormDto[];
}

export interface CampaignOptionDto {
  id: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
  campaignType: "organic" | "paid";
  targetAccountId?: string;
}

export interface CreativeAssetOptionDto {
  id: string;
  kind: "image" | "video" | "gif";
  originalName: string;
  previewUrl: string;
}

