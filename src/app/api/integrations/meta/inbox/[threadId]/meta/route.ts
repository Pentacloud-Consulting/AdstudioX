import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import { updateInboxThreadMeta } from "@/Backend/Meta/inboxUpgrades";

const patchSchema = z.object({
  status: z.enum(["open", "pending", "resolved"]).optional(),
  assignedToUserId: z.string().nullable().optional(),
  assignedToName: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ threadId: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { threadId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid thread update." },
        { status: 400 }
      );
    }

    const updated = await updateInboxThreadMeta({
      workspaceId: ctx.workspaceId,
      threadId,
      ...parsed.data,
    });
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Thread not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "meta.inbox.threadMeta.patch");
  }
}

