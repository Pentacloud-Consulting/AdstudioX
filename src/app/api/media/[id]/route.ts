import fs from "fs/promises";
import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteWorkspaceMediaAsset,
  getMediaFilePath,
  getWorkspaceMediaAssets,
} from "@/Backend/Media/storage";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const assets = await getWorkspaceMediaAssets(ctx.workspaceId, [id]);
    const asset = assets[0];
    const { fullPath, sizeBytes } = await getMediaFilePath(asset.storageKey);
    const buffer = await fs.readFile(fullPath);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(sizeBytes),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    return handleApiError(err, "media.get");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const deleted = await deleteWorkspaceMediaAsset(ctx.workspaceId, id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Media asset not found in this workspace." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "media.delete");
  }
}

