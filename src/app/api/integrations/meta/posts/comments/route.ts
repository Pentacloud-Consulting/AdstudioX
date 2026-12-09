import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  createOrReplyPostComment,
  deleteInboxComment,
  getOrSyncPostComments,
} from "@/Backend/Meta/inbox";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json({
        threadId: null,
        comments: [],
        warning: null,
      });
    }

    const url = new URL(request.url);
    const connectionId = url.searchParams.get("connectionId") || "";
    const postId = url.searchParams.get("postId") || "";
    const sync = url.searchParams.get("sync") !== "0";

    if (!connectionId || !postId) {
      return NextResponse.json(
        { error: "connectionId and postId query parameters are required." },
        { status: 400 }
      );
    }

    const result = await getOrSyncPostComments({
      workspaceId: ctx.workspaceId,
      connectionId,
      externalPostId: postId,
      sync,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "meta.posts.comments.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      connectionId?: string;
      postId?: string;
      text?: string;
      replyToCommentId?: string;
    };

    if (!body.connectionId || !body.postId || !body.text?.trim()) {
      return NextResponse.json(
        { error: "connectionId, postId, and text are required." },
        { status: 400 }
      );
    }

    const result = await createOrReplyPostComment({
      workspaceId: ctx.workspaceId,
      connectionId: body.connectionId,
      externalPostId: body.postId,
      text: body.text,
      replyToCommentId: body.replyToCommentId || undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err, "meta.posts.comments.post");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const messageId = url.searchParams.get("messageId") || "";
    if (!messageId) {
      return NextResponse.json(
        { error: "messageId query parameter is required." },
        { status: 400 }
      );
    }

    const result = await deleteInboxComment({
      workspaceId: ctx.workspaceId,
      messageId,
    });
    return NextResponse.json({ ok: true, deletedId: result.deletedId });
  } catch (err) {
    return handleApiError(err, "meta.posts.comments.delete");
  }
}

