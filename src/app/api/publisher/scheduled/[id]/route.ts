import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";
import {
  deleteWorkspaceScheduledPost,
  ensureBackgroundSchedulerStarted,
  retryWorkspaceScheduledPost,
  updateWorkspaceScheduledPost,
} from "@/Backend/Publisher/scheduler";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    ensureBackgroundSchedulerStarted();
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const origin = getRequestOrigin(request);

    const body = (await request.json()) as {
      action?: "edit" | "cancel" | "retry";
      title?: string;
      content?: string;
      selectedConnectionIds?: string[];
      mediaAssetIds?: string[];
      localDate?: string;
      localTime?: string;
      timezone?: string;
    };

    if (body?.action === "retry") {
      const scheduledPost = await retryWorkspaceScheduledPost({
        workspaceId: ctx.workspaceId,
        scheduleId: id,
      });
      return NextResponse.json({ ok: true, scheduledPost });
    }

    const scheduledPost = await updateWorkspaceScheduledPost({
      workspaceId: ctx.workspaceId,
      scheduleId: id,
      action: body?.action === "cancel" ? "cancel" : "edit",
      title: body?.title,
      content: body?.content,
      selectedConnectionIds: body?.selectedConnectionIds,
      mediaAssetIds: body?.mediaAssetIds,
      localDate: body?.localDate,
      localTime: body?.localTime,
      timezone: body?.timezone,
      requestOrigin: origin,
    });

    return NextResponse.json({ ok: true, scheduledPost });
  } catch (err) {
    return handleApiError(err, "publisher.scheduled.patch");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const result = await deleteWorkspaceScheduledPost({
      workspaceId: ctx.workspaceId,
      scheduleId: id,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "publisher.scheduled.delete");
  }
}

