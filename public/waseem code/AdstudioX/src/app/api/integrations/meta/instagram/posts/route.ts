import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { deleteInstagramMedia } from "@/Backend/Meta/analytics";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function PATCH() {
  return NextResponse.json(
    {
      error:
        "Meta's Instagram Graph API does not support editing captions of already-published posts. Use Repost in Publisher or delete this post.",
    },
    { status: 400 }
  );
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get("connectionId")?.trim() || "";
    const mediaId = searchParams.get("mediaId")?.trim() || "";

    if (!connectionId || !mediaId) {
      return NextResponse.json(
        { error: "connectionId and mediaId query parameters are required." },
        { status: 400 }
      );
    }

    const result = await deleteInstagramMedia({
      workspaceId: ctx.workspaceId,
      connectionId,
      mediaId,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "meta.instagram.posts.delete");
  }
}

