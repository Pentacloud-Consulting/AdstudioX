import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdAccountAnalyticsForClient } from "@/Backend/lib/linkedin/analytics";
import { persistLinkedInAdsReportToClientStorage } from "@/Backend/lib/linkedin/client-storage";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  readLinkedInJsonBody,
} from "@/Backend/lib/linkedin/route-utils";
import { exportLinkedInReportToStorage } from "@/Backend/Reporting/linkedin-report.service";

const requestSchema = z.object({
  adAccountId: z.union([z.string().trim().min(1), z.number().int().positive()]),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
});

function parseDays(value: string | null): 7 | 30 | 90 | null {
  if (value === "7") return 7;
  if (value === "30") return 30;
  if (value === "90") return 90;
  return null;
}

export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const url = new URL(request.url);
    const adAccountId = url.searchParams.get("adAccountId");
    const days = parseDays(url.searchParams.get("days"));
    if (!adAccountId?.trim() || !days) {
      return invalidLinkedInRequest(
        "adAccountId and days (7, 30, or 90) are required."
      );
    }

    const report = await getAdAccountAnalyticsForClient({
      workspaceId,
      adAccountId,
      days,
    });
    await persistLinkedInAdsReportToClientStorage({
      workspaceId,
      userId: ctx.userId,
      adAccountId,
      days,
      metrics: report.totals,
      daily: report.daily,
    });
    return NextResponse.json({ ok: true, report });
  } catch (error) {
    return linkedInRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const body = await readLinkedInJsonBody(request);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return invalidLinkedInRequest(
        parsed.error.issues[0]?.message ?? "Invalid analytics export request."
      );
    }

    const result = await exportLinkedInReportToStorage({
      workspaceId,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
