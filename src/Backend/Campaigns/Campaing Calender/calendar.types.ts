import type {
  CampaignChannel,
  CampaignStatus,
} from "../All Campaigns/campaigns.types";

export type CalendarEventSource = "campaign" | "scheduled_post" | "published";

export interface CalendarTimelineEvent {
  id: string;
  title: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  source: CalendarEventSource;
  startDate: string;
  endDate: string;
  accountName?: string;
  objective?: string;
}

