import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  ensureBackgroundSchedulerStarted,
  processDueScheduledPosts,
} from "@/Backend/Publisher/scheduler";

export async function POST(request: Request) {
  try {
    ensureBackgroundSchedulerStarted();
    const cronSecret = process.env.SCHEDULER_CRON_SECRET?.trim();
    const authHeader = request.headers.get("authorization");

    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      const stats = await processDueScheduledPosts();
      return NextResponse.json({ ok: true, ...stats });
    }

    const ctx = await requireWorkspaceSession();
    const stats = await processDueScheduledPosts({
      workspaceId: ctx.workspaceId,
    });
    return NextResponse.json({ ok: true, ...stats });
  } catch (err) {
    return handleApiError(err, "publisher.scheduled.process");
  }
}

