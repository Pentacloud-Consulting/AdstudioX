import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  SanitizedMediaAsset,
  saveUploadedMediaFile,
} from "@/Backend/Media/storage";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const formData = await request.formData();
    const files = formData
      .getAll("files")
      .concat(formData.getAll("file"))
      .filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "No media file provided." },
        { status: 400 }
      );
    }

    if (files.length > 10) {
      return NextResponse.json(
        { error: "You can upload up to 10 media files at once." },
        { status: 400 }
      );
    }

    const inAssetsLibraryRaw = formData.get("inAssetsLibrary");
    const inAssetsLibrary =
      typeof inAssetsLibraryRaw === "string"
        ? inAssetsLibraryRaw !== "false"
        : true;

    const uploaded: SanitizedMediaAsset[] = [];
    for (const file of files) {
      const saved = await saveUploadedMediaFile({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        file,
        inAssetsLibrary,
      });
      uploaded.push(saved);
    }

    return NextResponse.json({ ok: true, assets: uploaded }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "media.upload");
  }
}

