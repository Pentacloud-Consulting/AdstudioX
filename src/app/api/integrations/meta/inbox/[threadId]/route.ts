import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";
import {
  deleteInboxComment,
  getInboxThreadMessages,
  replyToInboxThread,
} from "@/Backend/Meta/inbox";

export async function GET(
  request: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { threadId } = await context.params;
    const url = new URL(request.url);
    const markReadParam = url.searchParams.get("markRead");
    const markRead = markReadParam !== "0" && markReadParam !== "false";

    const data = await getInboxThreadMessages({
      workspaceId: ctx.workspaceId,
      threadId,
      markRead,
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err, "meta.inbox.thread.get");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { threadId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      text?: string;
      replyToCommentId?: string;
      mediaAssetId?: string;
    };

    const message = await replyToInboxThread({
      workspaceId: ctx.workspaceId,
      threadId,
      text: typeof body.text === "string" ? body.text : "",
      replyToCommentId: body.replyToCommentId || undefined,
      mediaAssetId: body.mediaAssetId || undefined,
      requestOrigin: getRequestOrigin(request),
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "meta.inbox.thread.reply");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    let messageId = url.searchParams.get("messageId") || "";

    if (!messageId) {
      const body = (await request.json().catch(() => ({}))) as {
        messageId?: string;
      };
      messageId = body.messageId || "";
    }

    if (!messageId) {
      return NextResponse.json(
        { error: "messageId query parameter or body field is required." },
        { status: 400 }
      );
    }

    const result = await deleteInboxComment({
      workspaceId: ctx.workspaceId,
      messageId,
    });

    return NextResponse.json({ ok: true, deletedId: result.deletedId });
  } catch (err) {
    return handleApiError(err, "meta.inbox.comment.delete");
  }
}

