import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  createSavedReply,
  deleteSavedReply,
  listSavedReplies,
} from "@/Backend/Meta/inboxUpgrades";
import { listWorkspaceTeamMembers } from "@/Backend/Publisher/approvals";

const createSchema = z.object({
  title: z.string().min(1).max(80),
  shortcut: z.string().max(40).optional(),
  body: z.string().min(1).max(1500),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const [replies, teamMembers] = await Promise.all([
      listSavedReplies(ctx.workspaceId),
      listWorkspaceTeamMembers(ctx.workspaceId),
    ]);
    return NextResponse.json({ ok: true, replies, teamMembers });
  } catch (err) {
    return handleApiError(err, "meta.inbox.savedReplies.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid saved reply." },
        { status: 400 }
      );
    }
    const reply = await createSavedReply(ctx.workspaceId, parsed.data);
    return NextResponse.json({ ok: true, reply }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "meta.inbox.savedReplies.post");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "id is required." }, { status: 400 });
    }
    const deleted = await deleteSavedReply(ctx.workspaceId, id);
    return NextResponse.json({ ok: deleted });
  } catch (err) {
    return handleApiError(err, "meta.inbox.savedReplies.delete");
  }
}

