import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import {
  listPaidLeadsOverview,
  updatePaidLeadStatus,
  type PaidLeadStatus,
} from "@/Backend/Campaigns/Paid Ads";
import { getClientByosDbContext } from "@/Backend/DB/clientByosDb";

const patchStatusSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["new", "contacted", "qualified", "archived"]),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId")?.trim() || undefined;
    const statusRaw = url.searchParams.get("status")?.trim() || "all";
    const status = (
      ["new", "contacted", "qualified", "archived"].includes(statusRaw)
        ? statusRaw
        : "all"
    ) as PaidLeadStatus | "all";

    const byos = await getClientByosDbContext({
      workspaceId: ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
    });

    const data = await listPaidLeadsOverview(ctx.workspaceId, {
      campaignId,
      status,
    });
    return NextResponse.json({
      ok: true,
      storageConnected: Boolean(byos),
      data,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        { ok: false, error: { code: "unauthorized", message: err.message } },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "timeout",
          message: err instanceof Error ? err.message : "Failed to load leads.",
        },
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = patchStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "validation_error", message: "Invalid lead status update." },
        },
        { status: 400 }
      );
    }

    const updated = await updatePaidLeadStatus(
      ctx.workspaceId,
      parsed.data.id,
      parsed.data.status
    );
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "not_found", message: "Lead not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, lead: updated });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        { ok: false, error: { code: "unauthorized", message: err.message } },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "timeout",
          message: err instanceof Error ? err.message : "Failed to update lead.",
        },
      },
      { status: 500 }
    );
  }
}

