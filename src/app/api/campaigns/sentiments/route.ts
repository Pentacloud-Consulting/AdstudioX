import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import { CampaignAnalysisServiceError } from "@/Backend/Campaigns/Campaign Analysis";
import { getSentimentsOverview } from "@/Backend/Campaigns/Campaign Sentiments";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();

    const url = new URL(request.url);
    const channelRaw = url.searchParams.get("channel") || "all";
    const channel =
      channelRaw === "facebook" ||
      channelRaw === "instagram" ||
      channelRaw === "linkedin"
        ? channelRaw
        : "all";
    const from = url.searchParams.get("from")?.trim() || undefined;
    const to = url.searchParams.get("to")?.trim() || undefined;
    const campaignIdsRaw = url.searchParams.get("campaignIds")?.trim();
    const campaignIds = campaignIdsRaw
      ? campaignIdsRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10)
      : undefined;

    const data = await getSentimentsOverview(ctx.workspaceId, {
      channel,
      from,
      to,
      campaignIds,
    });

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "unauthorized", message: err.message },
        },
        { status: err.statusCode }
      );
    }
    if (err instanceof CampaignAnalysisServiceError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: err.code, message: err.message },
        },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "classification_failed",
          message:
            err instanceof Error
              ? err.message
              : "Failed to load campaign sentiments overview.",
        },
      },
      { status: 500 }
    );
  }
}
