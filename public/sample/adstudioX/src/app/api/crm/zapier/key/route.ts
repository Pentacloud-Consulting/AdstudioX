import { NextResponse } from "next/server";
import {
  ForbiddenError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import {
  createZapierKey,
  getZapierKeyStatus,
  revokeZapierKey,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

function assertCanManage(role: string): void {
  if (role !== "owner" && role !== "admin") {
    throw new ForbiddenError(
      "Only workspace owners and admins can manage the Zapier key."
    );
  }
}

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const status = await getZapierKeyStatus(ctx.workspaceId);
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    return handleApiError(err, "crm.zapier.key.get");
  }
}

/** Generates or rotates the key. The raw key is returned only in this response. */
export async function POST() {
  try {
    const ctx = await requireWorkspaceSession();
    assertCanManage(ctx.role);
    const { rawKey, status } = await createZapierKey({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
    });
    return NextResponse.json({ ok: true, key: rawKey, status });
  } catch (err) {
    return handleApiError(err, "crm.zapier.key.post");
  }
}

export async function DELETE() {
  try {
    const ctx = await requireWorkspaceSession();
    assertCanManage(ctx.role);
    await revokeZapierKey(ctx.workspaceId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "crm.zapier.key.delete");
  }
}

