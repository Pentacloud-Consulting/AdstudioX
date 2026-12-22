import { NextResponse } from "next/server";
import { getImageDownloadUrlForClient } from "@/Backend/LinkedIn/community";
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

    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    const imageUrn = url.searchParams.get("imageUrn")?.trim() ?? "";

    if (!organizationId || !imageUrn) {
      return invalidLinkedInRequest(
        "organizationId and imageUrn query parameters are required."
      );
    }

    const result = await getImageDownloadUrlForClient({
      clientId: workspaceId,
      organizationId,
      imageUrn,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
