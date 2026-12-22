import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import {
  CampaignAnalysisServiceError,
  getCampaignAnalysis,
} from "@/Backend/Campaigns/Campaign Analysis";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg().catch(() => null),
    ]);
    const { id } = await context.params;
    const url = new URL(request.url);
    const refreshParam = url.searchParams.get("refresh");
    const refresh = refreshParam === "1" || refreshParam === "true";

    const data = await getCampaignAnalysis(ctx.workspaceId, id, {
      refresh,
      clientEmail: storageOrg?.email ?? ctx.email,
    });
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "unauthorized", message: err.message },
        },
        { status: err.statusCode }
      );
    }
    if (err instanceof CampaignAnalysisServiceError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: err.code, message: err.message },
        },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "timeout",
          message:
            err instanceof Error ? err.message : "Failed to analyze campaign.",
        },
      },
      { status: 500 }
    );
  }
}
