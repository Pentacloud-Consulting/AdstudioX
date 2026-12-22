import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { fetchFacebookPageAnalytics } from "@/Backend/Meta/analytics";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get("connectionId")?.trim() || "";
    const cursor = searchParams.get("cursor")?.trim() || undefined;
    const postId = searchParams.get("postId")?.trim() || undefined;

    if (!connectionId) {
      return NextResponse.json(
        { error: "Missing connectionId parameter." },
        { status: 400 }
      );
    }

    const data = await fetchFacebookPageAnalytics({
      workspaceId: ctx.workspaceId,
      connectionId,
      cursor,
      postId,
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, "meta.facebook.analytics");
  }
}

