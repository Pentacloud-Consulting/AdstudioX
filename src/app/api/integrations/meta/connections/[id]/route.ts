import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  disconnectWorkspaceConnection,
  verifyWorkspaceConnectionStatus,
} from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const connection = await verifyWorkspaceConnectionStatus({
      workspaceId: ctx.workspaceId,
      connectionId: id,
    });

    if (!connection) {
      return NextResponse.json(
        { error: "Connected account not found in this workspace." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, connection });
  } catch (err) {
    return handleApiError(err, "meta.connections.verify");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const removed = await disconnectWorkspaceConnection({
      workspaceId: ctx.workspaceId,
      connectionId: id,
    });

    if (!removed) {
      return NextResponse.json(
        { error: "Connected account not found in this workspace." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "meta.connections.delete");
  }
}

