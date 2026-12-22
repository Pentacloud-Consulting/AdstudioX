export type CampaignChannel = "facebook" | "instagram" | "linkedin";
export type CampaignStatus = "active" | "inactive" | "scheduled" | "completed";
export type CampaignType = "organic" | "paid";

export interface ConnectedSocialTarget {
  id: string;
  platform: CampaignChannel;
  name: string;
  subtitle?: string;
}

export interface CampaignRecord {
  id: string;
  workspaceId: string;
  name: string;
  objective: string;
  campaignType: CampaignType;
  channel: CampaignChannel;
  status: CampaignStatus;
  budget: number;
  currency: string;
  startDate: string;
  endDate: string;
  targetAccountId?: string;
  targetAccountName?: string;
  adAccountId?: string;
  adAccountName?: string;
  leadFormId?: string;
  leadFormName?: string;
  mediaAssetId?: string;
  destinationUrl?: string;
  headline?: string;
  subtitle?: string;
  primaryText?: string;
  ctaType?: string;
  placementTarget?: "facebook" | "instagram" | "both";
  fbAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
  igAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
  remoteCampaignId?: string;
  remoteAdSetId?: string;
  remoteAdId?: string;
  remoteStatus?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCampaignInput {
  workspaceId: string;
  storageOrgId: string;
  name: string;
  objective: string;
  campaignType: CampaignType;
  channel: CampaignChannel;
  status?: CampaignStatus;
  budget?: number;
  currency?: string;
  startDate: string;
  endDate: string;
  targetAccountId?: string;
  targetAccountName?: string;
  adAccountId?: string;
  adAccountName?: string;
  leadFormId?: string;
  leadFormName?: string;
  mediaAssetId?: string;
  destinationUrl?: string;
  headline?: string;
  subtitle?: string;
  primaryText?: string;
  ctaType?: string;
  placementTarget?: "facebook" | "instagram" | "both";
  fbAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
  igAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
}

export interface UpdateCampaignInput {
  workspaceId: string;
  campaignId: string;
  name?: string;
  objective?: string;
  campaignType?: CampaignType;
  channel?: CampaignChannel;
  status?: CampaignStatus;
  budget?: number;
  currency?: string;
  startDate?: string;
  endDate?: string;
  targetAccountId?: string;
  targetAccountName?: string;
  adAccountId?: string;
  adAccountName?: string;
  leadFormId?: string;
  leadFormName?: string;
  mediaAssetId?: string;
  destinationUrl?: string;
  headline?: string;
  subtitle?: string;
  primaryText?: string;
  ctaType?: string;
  placementTarget?: "facebook" | "instagram" | "both";
  fbAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
  igAspectRatio?: "original" | "1:1" | "4:5" | "1.91:1" | "9:16";
  remoteCampaignId?: string;
  remoteAdSetId?: string;
  remoteAdId?: string;
  remoteStatus?: string;
}

