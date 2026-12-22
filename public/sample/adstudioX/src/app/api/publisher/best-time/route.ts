import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  getBestTimeToPostSuggestions,
  type BestTimeChannel,
} from "@/Backend/Publisher/bestTime";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const channelRaw = url.searchParams.get("channel")?.trim().toLowerCase();
    const channel: BestTimeChannel =
      channelRaw === "facebook" ||
      channelRaw === "instagram" ||
      channelRaw === "linkedin"
        ? channelRaw
        : "all";
    const timezone = url.searchParams.get("timezone")?.trim() || "UTC";

    const data = await getBestTimeToPostSuggestions({
      workspaceId: ctx.workspaceId,
      channel,
      timezone,
    });

    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return handleApiError(err, "publisher.bestTime.get");
  }
}

