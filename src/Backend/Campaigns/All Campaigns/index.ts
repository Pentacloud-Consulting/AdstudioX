export type {
  CampaignChannel,
  CampaignStatus,
  CampaignType,
  ConnectedSocialTarget,
  CampaignRecord,
  CreateCampaignInput,
  UpdateCampaignInput,
} from "./campaigns.types";

export {
  getConnectedSocialTargets,
  listCampaigns,
  createCampaign,
  updateCampaign,
  updateCampaignStatus,
  deleteCampaign,
} from "./campaigns.service";

