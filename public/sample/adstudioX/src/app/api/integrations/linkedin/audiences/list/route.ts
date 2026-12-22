import { NextResponse } from "next/server";
import { listAudiencesForClient } from "@/Backend/LinkedIn/audiences";
import { requireLinkedInContext } from "@/Backend/LinkedIn/context";
import { assertCan } from "@/Backend/LinkedIn/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
} from "@/Backend/LinkedIn/route-utils";

export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");

    const adAccountId = new URL(request.url).searchParams.get("adAccountId");
    if (!adAccountId?.trim()) {
      return invalidLinkedInRequest("adAccountId is required.");
    }

    const result = await listAudiencesForClient({
      workspaceId,
      adAccountId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
