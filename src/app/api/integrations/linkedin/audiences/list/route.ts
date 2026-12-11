import { NextResponse } from "next/server";
import { listAudiencesForClient } from "@/Backend/lib/linkedin/audiences";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  unauthorizedLinkedInResponse,
} from "@/Backend/lib/linkedin/route-utils";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

export async function GET(request: Request) {
  const org = await getAuthenticatedStorageOrg();
  if (!org) return unauthorizedLinkedInResponse();

  const adAccountId = new URL(request.url).searchParams.get("adAccountId");
  if (!adAccountId?.trim()) {
    return invalidLinkedInRequest("adAccountId is required.");
  }

  try {
    const result = await listAudiencesForClient({
      clientId: org.email,
      adAccountId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
