import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";
import {
  createScheduledPost,
  ensureBackgroundSchedulerStarted,
  listWorkspaceScheduledPosts,
} from "@/Backend/Publisher/scheduler";

export async function GET() {
  try {
    ensureBackgroundSchedulerStarted();
    const ctx = await requireWorkspaceSession();
    const scheduled = await listWorkspaceScheduledPosts(ctx.workspaceId);
    return NextResponse.json({ scheduled });
  } catch (err) {
    return handleApiError(err, "publisher.scheduled.list");
  }
}

export async function POST(request: Request) {
  try {
    ensureBackgroundSchedulerStarted();
    const ctx = await requireWorkspaceSession();
    const origin = getRequestOrigin(request);

    const body = (await request.json()) as {
      title?: string;
      content?: string;
      selectedConnectionIds?: string[];
      mediaAssetIds?: string[];
      localDate?: string;
      localTime?: string;
      timezone?: string;
    };

    const scheduledPost = await createScheduledPost({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      title: body?.title,
      content: body?.content || "",
      selectedConnectionIds: Array.isArray(body?.selectedConnectionIds)
        ? body.selectedConnectionIds
        : [],
      mediaAssetIds: Array.isArray(body?.mediaAssetIds)
        ? body.mediaAssetIds
        : [],
      localDate: body?.localDate || "",
      localTime: body?.localTime || "",
      timezone: body?.timezone || "UTC",
      requestOrigin: origin,
    });

    return NextResponse.json({ ok: true, scheduledPost }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "publisher.scheduled.create");
  }
}

