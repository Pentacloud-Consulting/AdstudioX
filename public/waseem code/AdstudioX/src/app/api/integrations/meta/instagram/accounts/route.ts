import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  commitPendingOAuthSelection,
  getPendingOAuthSelection,
} from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const selectionId = new URL(request.url).searchParams.get("selection");
    if (!selectionId) {
      return NextResponse.json(
        { error: "Missing selection parameter." },
        { status: 400 }
      );
    }

    const pending = await getPendingOAuthSelection({
      selectionId,
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      platform: "instagram",
    });

    if (!pending) {
      return NextResponse.json(
        { error: "Selection session expired or not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(pending);
  } catch (err) {
    return handleApiError(err, "meta.instagram.accounts.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      selectionId?: string;
      selectedAccountIds?: string[];
    };

    if (!body.selectionId || !Array.isArray(body.selectedAccountIds)) {
      return NextResponse.json(
        { error: "selectionId and selectedAccountIds are required." },
        { status: 400 }
      );
    }

    const connections = await commitPendingOAuthSelection({
      selectionId: body.selectionId,
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      platform: "instagram",
      selectedAccountIds: body.selectedAccountIds,
    });

    return NextResponse.json({ ok: true, connections });
  } catch (err) {
    return handleApiError(err, "meta.instagram.accounts.post");
  }
}

