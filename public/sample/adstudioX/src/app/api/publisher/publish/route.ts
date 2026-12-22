import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { executeMultiPlatformPublish } from "@/Backend/Publisher/publishOrchestrator";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      idempotencyKey?: string;
      draftId?: string | null;
      content?: string;
      platformContents?: {
        facebook?: string;
        instagram?: string;
      };
      selectedConnectionIds?: string[];
      mediaAssetIds?: string[];
    };

    const headerKey = request.headers.get("idempotency-key")?.trim();
    const idempotencyKey = (body.idempotencyKey || headerKey || "").trim();

    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "idempotencyKey is required." },
        { status: 400 }
      );
    }

    const result = await executeMultiPlatformPublish({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      idempotencyKey,
      draftId: body.draftId || null,
      content: body.content ?? "",
      platformContents: body.platformContents,
      selectedConnectionIds: Array.isArray(body.selectedConnectionIds)
        ? body.selectedConnectionIds
        : [],
      mediaAssetIds: Array.isArray(body.mediaAssetIds)
        ? body.mediaAssetIds
        : [],
      requestOrigin: getRequestOrigin(request),
    });

    return NextResponse.json({
      ok: result.batch.status !== "failed",
      deduplicated: result.deduplicated,
      batch: result.batch,
    });
  } catch (err) {
    return handleApiError(err, "publisher.publish");
  }
}

