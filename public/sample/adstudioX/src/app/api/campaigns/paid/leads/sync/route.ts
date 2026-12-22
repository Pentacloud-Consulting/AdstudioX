import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import { CampaignAnalysisServiceError } from "@/Backend/Campaigns/Campaign Analysis";
import { syncMetaInstantLeads } from "@/Backend/Campaigns/Paid Ads";

const syncSchema = z.object({
  pageId: z.string().trim().min(1, "Select a Facebook Page to sync leads from."),
  campaignId: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "validation_error",
            message: parsed.error.issues[0]?.message ?? "Invalid sync request.",
          },
        },
        { status: 400 }
      );
    }

    const res = await syncMetaInstantLeads({
      workspaceId: ctx.workspaceId,
      pageId: parsed.data.pageId,
      campaignId: parsed.data.campaignId,
    });
    return NextResponse.json({ ok: true, data: res });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        { ok: false, error: { code: "unauthorized", message: err.message } },
        { status: err.statusCode }
      );
    }
    if (err instanceof CampaignAnalysisServiceError) {
      return NextResponse.json(
        { ok: false, error: { code: err.code, message: err.message } },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "timeout",
          message:
            err instanceof Error ? err.message : "Failed to sync Meta leads.",
        },
      },
      { status: 500 }
    );
  }
}

