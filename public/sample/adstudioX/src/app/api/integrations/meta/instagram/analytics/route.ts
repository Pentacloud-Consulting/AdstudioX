import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { fetchInstagramAccountAnalytics } from "@/Backend/Meta/analytics";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get("connectionId")?.trim() || "";
    const cursor = searchParams.get("cursor")?.trim() || undefined;
    const mediaId = searchParams.get("mediaId")?.trim() || undefined;

    if (!connectionId) {
      return NextResponse.json(
        { error: "Missing connectionId parameter." },
        { status: 400 }
      );
    }

    const data = await fetchInstagramAccountAnalytics({
      workspaceId: ctx.workspaceId,
      connectionId,
      cursor,
      mediaId,
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, "meta.instagram.analytics");
  }
}

