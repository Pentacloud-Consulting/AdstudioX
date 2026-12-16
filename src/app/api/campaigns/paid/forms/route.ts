import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import { CampaignAnalysisServiceError } from "@/Backend/Campaigns/Campaign Analysis";
import {
  createLeadForm,
  deleteLeadForm,
  listLeadForms,
} from "@/Backend/Campaigns/Paid Ads";

const fieldSchema = z.object({
  key: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  type: z.enum(["text", "email", "tel"]),
  required: z.boolean(),
});

const createFormSchema = z.object({
  campaignId: z.string().trim().optional(),
  channel: z.enum(["facebook", "instagram", "linkedin"]).optional(),
  name: z.string().trim().min(2, "Form name is required.").max(120),
  headline: z.string().trim().min(2, "Form headline is required.").max(160),
  subtitle: z.string().trim().max(200).optional(),
  primaryText: z.string().trim().max(1000).optional(),
  description: z.string().trim().max(1000).optional(),
  mediaAssetId: z.string().trim().optional(),
  fields: z.array(fieldSchema).max(10).optional(),
  ctaType: z
    .enum([
      "SIGN_UP",
      "LEARN_MORE",
      "GET_QUOTE",
      "APPLY_NOW",
      "CONTACT_US",
      "SEND_MESSAGE",
    ])
    .optional(),
  ctaLabel: z.string().trim().max(40).optional(),
  placementTarget: z.enum(["facebook", "instagram", "both"]).optional(),
  fbAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
  igAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
  privacyPolicyUrl: z.string().trim().max(300).optional(),
  thankYouMessage: z.string().trim().max(400).optional(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId")?.trim() || undefined;
    const forms = await listLeadForms(ctx.workspaceId, campaignId);
    return NextResponse.json({ ok: true, forms });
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
          message: err instanceof Error ? err.message : "Failed to load forms.",
        },
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = createFormSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "validation_error",
            message: parsed.error.issues[0]?.message ?? "Invalid form input.",
          },
        },
        { status: 400 }
      );
    }

    const form = await createLeadForm({
      workspaceId: ctx.workspaceId,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, form }, { status: 201 });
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
          code: "validation_error",
          message: err instanceof Error ? err.message : "Failed to create form.",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: { code: "validation_error", message: "Form ID is required." } },
        { status: 400 }
      );
    }
    const deleted = await deleteLeadForm(ctx.workspaceId, id);
    return NextResponse.json({ ok: true, deleted });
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
          message: err instanceof Error ? err.message : "Failed to delete form.",
        },
      },
      { status: 500 }
    );
  }
}

