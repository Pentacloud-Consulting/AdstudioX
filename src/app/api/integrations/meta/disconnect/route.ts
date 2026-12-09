import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { disconnectWorkspaceMetaIntegration } from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    let resetAppConfig = true;
    try {
      const body = (await request.json()) as { resetAppConfig?: boolean };
      if (typeof body?.resetAppConfig === "boolean") {
        resetAppConfig = body.resetAppConfig;
      }
    } catch {
      // Empty body defaults to full reset of workspace Meta configuration
    }

    const result = await disconnectWorkspaceMetaIntegration(ctx.workspaceId, {
      resetAppConfig,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "meta.disconnect");
  }
}
