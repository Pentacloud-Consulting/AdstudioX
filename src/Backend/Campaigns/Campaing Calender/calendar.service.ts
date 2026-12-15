import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { listCampaigns } from "../All Campaigns/campaigns.service";
import type {
  CampaignChannel,
  CampaignStatus,
} from "../All Campaigns/campaigns.types";
import type { CalendarTimelineEvent } from "./calendar.types";

export async function getCalendarTimeline(params: {
  workspaceId: string;
  channel?: CampaignChannel | "all";
  status?: CampaignStatus | "all";
}): Promise<CalendarTimelineEvent[]> {
  const events: CalendarTimelineEvent[] = [];

  // 1. Campaigns (Active, Inactive, Scheduled, Completed)
  const campaigns = await listCampaigns({
    workspaceId: params.workspaceId,
    channel: params.channel,
    status: params.status,
  });

  for (const camp of campaigns) {
    events.push({
      id: camp.id,
      title: camp.name,
      channel: camp.channel,
      status: camp.status,
      source: "campaign",
      startDate: camp.startDate,
      endDate: camp.endDate,
      accountName: camp.targetAccountName,
      objective: camp.objective,
    });
  }

  // 2. Scheduled & Published posts from Publisher
  if (isMongoConfigured() && ObjectId.isValid(params.workspaceId)) {
    const wsId = new ObjectId(params.workspaceId);
    const { scheduledPosts, socialConnections } = await getCollections();
    const [posts, connections] = await Promise.all([
      scheduledPosts
        .find({ workspaceId: wsId })
        .sort({ scheduledForUtc: 1 })
        .limit(150)
        .toArray(),
      socialConnections.find({ workspaceId: wsId }).toArray(),
    ]);

    const connMap = new Map(
      connections
        .filter((c) => Boolean(c._id))
        .map((c) => [c._id!.toHexString(), c])
    );

    for (const post of posts) {
      const firstConnId = post.selectedConnectionIds?.[0];
      const conn = firstConnId ? connMap.get(firstConnId) : undefined;
      const channel: CampaignChannel =
        conn?.platform === "instagram" || conn?.platform === "facebook"
          ? conn.platform
          : "facebook";

      if (params.channel && params.channel !== "all" && channel !== params.channel) {
        continue;
      }

      const mappedStatus: CampaignStatus =
        post.status === "published"
          ? "completed"
          : post.status === "cancelled" || post.status === "failed"
            ? "inactive"
            : "scheduled";

      if (params.status && params.status !== "all" && mappedStatus !== params.status) {
        continue;
      }

      const isoDate = post.scheduledForUtc.toISOString();
      events.push({
        id: post._id ? post._id.toHexString() : isoDate,
        title: post.title || post.content?.slice(0, 60) || "Scheduled Post",
        channel,
        status: mappedStatus,
        source: post.status === "published" ? "published" : "scheduled_post",
        startDate: isoDate,
        endDate: isoDate,
        accountName: conn?.accountName,
      });
    }
  }

  events.sort(
    (a, b) => (Date.parse(a.startDate) || 0) - (Date.parse(b.startDate) || 0)
  );
  return events;
}

