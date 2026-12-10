import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import {
  createWorkspaceDraft,
  listWorkspaceDrafts,
} from "@/Backend/Publisher/draftsAndHistory";
import { handleApiError } from "@/Backend/Meta/httpError";
import { SocialPlatform } from "@/Backend/DB/models";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json({ drafts: [], databaseConfigured: false });
    }
    const drafts = await listWorkspaceDrafts(ctx.workspaceId);
    return NextResponse.json({ drafts, databaseConfigured: true });
  } catch (err) {
    return handleApiError(err, "publisher.drafts.list");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      targetPlatforms?: SocialPlatform[];
      selectedConnectionIds?: string[];
      mediaAssetIds?: string[];
    };

    const draft = await createWorkspaceDraft({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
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

    return NextResponse.json({ ok: true, draft }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "publisher.drafts.create");
  }
}

