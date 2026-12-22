import { NextResponse } from "next/server";
import { persistLinkedInEngagementCountsToClientStorage } from "@/Backend/LinkedIn/client-storage";
import { getPostSocialMetadataForClient } from "@/Backend/LinkedIn/community";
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
    const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";

    if (!organizationId || !postUrn) {
      return invalidLinkedInRequest(
        "organizationId and postUrn query parameters are required."
      );
    }

    const counts = await getPostSocialMetadataForClient({
      clientId: workspaceId,
      organizationId,
      postUrn,
    });
    await persistLinkedInEngagementCountsToClientStorage({
      workspaceId,
      organizationId,
      postUrn,
      likeCount: counts.likeCount,
      commentCount: counts.commentCount,
    });
    return NextResponse.json({ ok: true, counts });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
