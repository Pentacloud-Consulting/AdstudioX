import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteFacebookPagePost,
  updateFacebookPagePost,
} from "@/Backend/Meta/analytics";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      connectionId?: string;
      postId?: string;
      message?: string;
    };

    if (!body?.connectionId || !body?.postId || typeof body?.message !== "string") {
      return NextResponse.json(
        { error: "connectionId, postId, and message are required." },
        { status: 400 }
      );
    }

    const result = await updateFacebookPagePost({
      workspaceId: ctx.workspaceId,
      connectionId: body.connectionId,
      postId: body.postId,
      message: body.message,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "meta.facebook.posts.patch");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get("connectionId")?.trim() || "";
    const postId = searchParams.get("postId")?.trim() || "";

    if (!connectionId || !postId) {
      return NextResponse.json(
        { error: "connectionId and postId query parameters are required." },
        { status: 400 }
      );
    }

    const result = await deleteFacebookPagePost({
      workspaceId: ctx.workspaceId,
      connectionId,
      postId,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "meta.facebook.posts.delete");
  }
}

