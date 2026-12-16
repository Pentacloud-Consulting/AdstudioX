import { NextResponse } from "next/server";
import { persistLinkedInEngagementCountsToClientStorage } from "@/Backend/lib/linkedin/client-storage";
import { getPostSocialMetadataForClient } from "@/Backend/lib/linkedin/community";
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
