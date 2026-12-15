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
}

