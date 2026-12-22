import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import { getCampaignById } from "@/Backend/Campaigns/All Campaigns";
import { CampaignAnalysisServiceError } from "@/Backend/Campaigns/Campaign Analysis";
import { launchMetaPaidAdCampaign } from "@/Backend/Campaigns/Paid Ads";

const launchSchema = z.object({
  adAccountId: z.string().trim().min(1, "Select a Meta Ad Account."),
  adAccountName: z.string().trim().optional(),
  pageId: z.string().trim().min(1, "Select a connected Facebook Page."),
  instagramActorId: z.string().trim().optional(),
  dailyBudget: z.number().positive("Daily budget must be greater than 0."),
  currency: z.string().trim().max(8).optional(),
  adObjective: z.enum([
    "OUTCOME_LEADS",
    "OUTCOME_TRAFFIC",
    "OUTCOME_AWARENESS",
    "OUTCOME_ENGAGEMENT",
  ]),
  mediaAssetId: z.string().trim().min(1, "Select an image or video creative."),
  primaryText: z
    .string()
    .trim()
    .min(2, "Primary ad text is required.")
    .max(1000),
  headline: z.string().trim().min(2, "Headline is required.").max(120),
  subtitle: z.string().trim().max(200).optional(),
  ctaType: z.enum([
    "SIGN_UP",
    "LEARN_MORE",
    "GET_QUOTE",
    "APPLY_NOW",
    "CONTACT_US",
    "SEND_MESSAGE",
  ]),
  leadFormId: z.string().trim().optional(),
  leadFormName: z.string().trim().optional(),
  destinationUrl: z.string().trim().max(500).optional(),
  countryCode: z.string().trim().length(2).optional(),
  activateImmediately: z.boolean().optional(),
  placementTarget: z.enum(["facebook", "instagram", "both"]).optional(),
  fbAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
  igAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireWorkspaceSession();
    const { id } = await context.params;
    const campaign = await getCampaignById(ctx.workspaceId, id);

    if (!campaign) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "not_found", message: "Campaign not found." },
        },
        { status: 404 }
      );
    }

    if (campaign.campaignType !== "paid") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "unsupported_type",
            message: "Only Paid campaigns can be launched to Meta Ads Manager.",
          },
        },
        { status: 400 }
      );
    }

    if (campaign.channel === "linkedin") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "unsupported_channel",
            message:
              "Create LinkedIn Sponsored Campaigns in LinkedIn Campaign Manager, then view live spend/leads here.",
          },
        },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = launchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "validation_error",
            message:
              parsed.error.issues[0]?.message ?? "Invalid Paid Ad configuration.",
          },
        },
        { status: 400 }
      );
    }

    const result = await launchMetaPaidAdCampaign({
      workspaceId: ctx.workspaceId,
      campaignId: id,
      ...parsed.data,
    });

    return NextResponse.json({ ok: true, data: result }, { status: 201 });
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
          code: "validation_error",
          message:
            err instanceof Error ? err.message : "Failed to launch Paid Ad.",
        },
      },
      { status: 500 }
    );
  }
}

