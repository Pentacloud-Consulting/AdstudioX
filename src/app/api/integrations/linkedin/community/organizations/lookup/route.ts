import { NextResponse } from "next/server";
import { lookupOrganizationByVanityNameForClient } from "@/Backend/lib/linkedin/community";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
} from "@/Backend/lib/linkedin/route-utils";

export async function GET(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "publish");

    const url = new URL(request.url);
    const query = url.searchParams.get("query")?.trim() ?? "";
    if (!query) {
      return invalidLinkedInRequest(
        "Please enter a company page URL or vanity name."
      );
    }

    const organization = await lookupOrganizationByVanityNameForClient({
      clientId: workspaceId,
      query,
    });
    return NextResponse.json({ ok: true, organization });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
