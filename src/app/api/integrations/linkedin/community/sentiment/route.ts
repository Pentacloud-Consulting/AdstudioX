import { NextResponse } from "next/server";
import { persistLinkedInSentimentSummaryToClientStorage } from "@/Backend/lib/linkedin/client-storage";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
} from "@/Backend/lib/linkedin/route-utils";
import {
  getPostSentimentForClient,
  type SentimentWindowDays,
} from "@/Backend/lib/linkedin/sentiment";

function parseDays(raw: string | null): SentimentWindowDays | null {
  if (!raw) return 30;
  if (raw === "7") return 7;
  if (raw === "30") return 30;
  if (raw === "90") return 90;
  return null;
}

export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";
    const days = parseDays(url.searchParams.get("days"));

    if (!organizationId || !postUrn) {
      return invalidLinkedInRequest(
        "organizationId and postUrn query parameters are required."
      );
    }
    if (!days) {
      return invalidLinkedInRequest("days must be 7, 30, or 90.");
    }

    const sentiment = await getPostSentimentForClient({
      workspaceId,
      organizationId,
      postUrn,
      days,
    });

    await persistLinkedInSentimentSummaryToClientStorage({
      workspaceId,
      organizationId: sentiment.organizationId,
      postUrn: sentiment.postUrn,
      days: sentiment.windowDays,
      positive: sentiment.positive,
      neutral: sentiment.neutral,
      negative: sentiment.negative,
      total: sentiment.total,
      commentScore: sentiment.commentScore,
      reactionCounts: sentiment.reactionCounts as Record<string, number>,
      totalReactions: sentiment.totalReactions,
      overallMood: sentiment.overallMood,
    });

    return NextResponse.json({ ok: true, sentiment });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
