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
  getCampaignById,
  createCampaign,
  updateCampaign,
  updateCampaignStatus,
  deleteCampaign,
} from "./campaigns.service";

