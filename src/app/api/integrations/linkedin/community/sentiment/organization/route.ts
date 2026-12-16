import { NextResponse } from "next/server";
import { persistLinkedInPageSentimentSummaryToClientStorage } from "@/Backend/lib/linkedin/client-storage";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
} from "@/Backend/lib/linkedin/route-utils";
import {
  getPageSentimentForClient,
  type SentimentWindowDays,
} from "@/Backend/lib/linkedin/sentiment";

function parseDays(raw: string | null): SentimentWindowDays | null {
  if (!raw) return 30;
  if (raw === "7") return 7;
  if (raw === "30") return 30;
  if (raw === "90") return 90;
  return null;
}

/**
 * On-demand Company Page sentiment: comments and reactions across the Page's
 * posts created in the last 7/30/90 days. GET ?organizationId=...&days=7|30|90
 */
export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    const days = parseDays(url.searchParams.get("days"));

    if (!organizationId) {
      return invalidLinkedInRequest("organizationId query parameter is required.");
    }
    if (!days) {
      return invalidLinkedInRequest("days must be 7, 30, or 90.");
    }

    const sentiment = await getPageSentimentForClient({
      workspaceId,
      organizationId,
      days,
    });

    // Only persist complete runs, so a usage-limited partial scan never overwrites a full one.
    if (sentiment.partialReason !== "usage_limit") {
      await persistLinkedInPageSentimentSummaryToClientStorage({
        workspaceId,
        organizationId: sentiment.organizationId,
        days: sentiment.windowDays,
        positive: sentiment.positive,
        neutral: sentiment.neutral,
        negative: sentiment.negative,
        total: sentiment.total,
        commentScore: sentiment.commentScore,
        reactionCounts: sentiment.reactionCounts as Record<string, number>,
        totalReactions: sentiment.totalReactions,
        overallMood: sentiment.overallMood,
        postsInWindow: sentiment.postsInWindow,
        postsAnalyzed: sentiment.postsAnalyzed,
        partial: sentiment.partial,
        posts: sentiment.posts,
      });
    }

    return NextResponse.json({ ok: true, sentiment });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
