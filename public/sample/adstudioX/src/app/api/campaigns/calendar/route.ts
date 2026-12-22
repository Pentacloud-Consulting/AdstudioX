import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import type {
  CampaignChannel,
  CampaignStatus,
} from "@/Backend/Campaigns/All Campaigns";
import { getCalendarTimeline } from "@/Backend/Campaigns/Campaing Calender";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const channel = (url.searchParams.get("channel") || "all") as
      | CampaignChannel
      | "all";
    const status = (url.searchParams.get("status") || "all") as
      | CampaignStatus
      | "all";

    const events = await getCalendarTimeline({
      workspaceId: ctx.workspaceId,
      channel,
      status,
    });

    return NextResponse.json({ ok: true, events });
  } catch (err) {
    return handleApiError(err, "campaigns.calendar");
  }
}

