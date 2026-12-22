import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteWorkspaceDraft,
  updateWorkspaceDraft,
} from "@/Backend/Publisher/draftsAndHistory";
import { handleApiError } from "@/Backend/Meta/httpError";
import { SocialPlatform } from "@/Backend/DB/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      targetPlatforms?: SocialPlatform[];
      selectedConnectionIds?: string[];
      mediaAssetIds?: string[];
    };

    const draft = await updateWorkspaceDraft({
      workspaceId: ctx.workspaceId,
      draftId: id,
      title: body.title,
      content: body.content ?? "",
      targetPlatforms: Array.isArray(body.targetPlatforms)
        ? body.targetPlatforms.filter(
            (p): p is SocialPlatform => p === "facebook" || p === "instagram"
          )
        : [],
      selectedConnectionIds: Array.isArray(body.selectedConnectionIds)
        ? body.selectedConnectionIds
        : [],
      mediaAssetIds: Array.isArray(body.mediaAssetIds)
        ? body.mediaAssetIds
        : [],
    });

    if (!draft) {
      return NextResponse.json(
        { error: "Draft not found in this workspace." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, draft });
  } catch (err) {
    return handleApiError(err, "publisher.drafts.update");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const deleted = await deleteWorkspaceDraft(ctx.workspaceId, id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Draft not found in this workspace." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "publisher.drafts.delete");
  }
}

