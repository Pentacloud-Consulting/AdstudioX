import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdAccountAnalyticsForClient } from "@/Backend/lib/linkedin/analytics";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  readLinkedInJsonBody,
  unauthorizedLinkedInResponse,
} from "@/Backend/lib/linkedin/route-utils";
import { exportLinkedInReportToStorage } from "@/Backend/Reporting/linkedin-report.service";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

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
  const org = await getAuthenticatedStorageOrg();
  if (!org) return unauthorizedLinkedInResponse();

  const url = new URL(request.url);
  const adAccountId = url.searchParams.get("adAccountId");
  const days = parseDays(url.searchParams.get("days"));
  if (!adAccountId?.trim() || !days) {
    return invalidLinkedInRequest(
      "adAccountId and days (7, 30, or 90) are required."
    );
  }

  try {
    const report = await getAdAccountAnalyticsForClient({
      clientId: org.email,
      adAccountId,
      days,
    });
    return NextResponse.json({ ok: true, report });
  } catch (error) {
    return linkedInRouteError(error);
  }
}

export async function POST(request: Request) {
  const org = await getAuthenticatedStorageOrg();
  if (!org) return unauthorizedLinkedInResponse();

  const body = await readLinkedInJsonBody(request);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return invalidLinkedInRequest(
      parsed.error.issues[0]?.message ?? "Invalid analytics export request."
    );
  }

  try {
    const result = await exportLinkedInReportToStorage({
      clientId: org.email,
      workspaceId: org.orgId,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
