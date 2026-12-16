import { NextResponse } from "next/server";
import {
  getOrganizationAnalyticsForClient,
  getPostShareAnalyticsForClient,
} from "@/Backend/lib/linkedin/community";
import {
  persistLinkedInPageAnalyticsToClientStorage,
  persistLinkedInPostAnalyticsToClientStorage,
} from "@/Backend/lib/linkedin/client-storage";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
} from "@/Backend/lib/linkedin/route-utils";

export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    if (!organizationId) {
      return invalidLinkedInRequest(
        "organizationId query parameter is required."
      );
    }

    const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";
    if (postUrn) {
      const postAnalytics = await getPostShareAnalyticsForClient({
        clientId: workspaceId,
        organizationId,
        postUrn,
      });
      await persistLinkedInPostAnalyticsToClientStorage({
        workspaceId,
        userId: ctx.userId,
        organizationId,
        postUrn,
        metrics: postAnalytics as unknown as Record<string, unknown>,
      });
      return NextResponse.json({ ok: true, postAnalytics });
    }

    const daysParam = Number(url.searchParams.get("days") ?? "7");
    if (!Number.isInteger(daysParam) || ![7, 30, 90].includes(daysParam)) {
      return invalidLinkedInRequest("days must be 7, 30, or 90.");
    }

    const report = await getOrganizationAnalyticsForClient({
      clientId: workspaceId,
      organizationId,
      days: daysParam,
    });
    await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId,
      userId: ctx.userId,
      organizationId,
      days: daysParam,
      totals: report.totals as unknown as Record<string, unknown>,
      daily: report.daily as unknown as Array<Record<string, unknown>>,
    });
    return NextResponse.json({ ok: true, ...report });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
