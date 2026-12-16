import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import {
  CampaignAnalysisServiceError,
  exportCampaignAnalysis,
} from "@/Backend/Campaigns/Campaign Analysis";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

const exportBodySchema = z.object({
  kinds: z
    .array(z.enum(["sentiment", "report"]))
    .min(1, "Select at least one export kind ('sentiment' or 'report')."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);

    const body = await request.json().catch(() => ({}));
    const parsed = exportBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "validation_error",
            message:
              parsed.error.issues[0]?.message ?? "Invalid export payload.",
          },
        },
        { status: 400 }
      );
    }

    const { id } = await context.params;
    const result = await exportCampaignAnalysis({
      workspaceId: ctx.workspaceId,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      campaignId: id,
      kinds: parsed.data.kinds,
    });

    return NextResponse.json({
      ok: true,
      data: {
        provider: result.provider,
        writtenCount: result.writtenCount,
      },
    });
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
          code: "no_connection",
          message:
            err instanceof Error
              ? err.message
              : "Failed to export campaign analysis.",
        },
      },
      { status: 500 }
    );
  }
}
