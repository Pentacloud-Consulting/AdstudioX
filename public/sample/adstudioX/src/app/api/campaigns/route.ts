import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  createCampaign,
  deleteCampaign,
  getConnectedSocialTargets,
  listCampaigns,
  updateCampaign,
  type CampaignChannel,
  type CampaignStatus,
} from "@/Backend/Campaigns/All Campaigns";
import { getClientByosDbContext } from "@/Backend/DB/clientByosDb";
import { handleApiError } from "@/Backend/Meta/httpError";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

const createSchema = z.object({
  name: z.string().trim().min(2, "Campaign name is required.").max(120),
  objective: z.string().trim().min(2, "Objective is required.").max(200),
  campaignType: z.enum(["organic", "paid"]),
  channel: z.enum(["facebook", "instagram", "linkedin"]),
  status: z.enum(["active", "inactive", "scheduled", "completed"]).optional(),
  budget: z.number().min(0).max(10_000_000).optional(),
  currency: z.string().trim().max(8).optional(),
  startDate: z.string().trim().min(1),
  endDate: z.string().trim().min(1),
  targetAccountId: z.string().trim().optional(),
  targetAccountName: z.string().trim().optional(),
  adAccountId: z.string().trim().optional(),
  adAccountName: z.string().trim().optional(),
  leadFormId: z.string().trim().optional(),
  leadFormName: z.string().trim().optional(),
  mediaAssetId: z.string().trim().optional(),
  destinationUrl: z.string().trim().max(500).optional(),
  headline: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(200).optional(),
  primaryText: z.string().trim().max(1000).optional(),
  ctaType: z.string().trim().max(40).optional(),
  placementTarget: z.enum(["facebook", "instagram", "both"]).optional(),
  fbAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
  igAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
});

const patchSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  objective: z.string().trim().min(2).max(200).optional(),
  campaignType: z.enum(["organic", "paid"]).optional(),
  channel: z.enum(["facebook", "instagram", "linkedin"]).optional(),
  status: z.enum(["active", "inactive", "scheduled", "completed"]).optional(),
  budget: z.number().min(0).max(10_000_000).optional(),
  currency: z.string().trim().max(8).optional(),
  startDate: z.string().trim().min(1).optional(),
  endDate: z.string().trim().min(1).optional(),
  targetAccountId: z.string().trim().optional(),
  targetAccountName: z.string().trim().optional(),
  adAccountId: z.string().trim().optional(),
  adAccountName: z.string().trim().optional(),
  leadFormId: z.string().trim().optional(),
  leadFormName: z.string().trim().optional(),
  mediaAssetId: z.string().trim().optional(),
  destinationUrl: z.string().trim().max(500).optional(),
  headline: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(200).optional(),
  primaryText: z.string().trim().max(1000).optional(),
  ctaType: z.string().trim().max(40).optional(),
  placementTarget: z.enum(["facebook", "instagram", "both"]).optional(),
  fbAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
  igAspectRatio: z.enum(["original", "1:1", "4:5", "1.91:1", "9:16"]).optional(),
});

export async function GET(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const channel = (url.searchParams.get("channel") || "all") as
      | CampaignChannel
      | "all";
    const status = (url.searchParams.get("status") || "all") as
      | CampaignStatus
      | "all";

    const byos = await getClientByosDbContext({
      storageOrgId: storageOrg?.orgId,
      workspaceId: ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
    });

    const [campaigns, connectedTargets] = await Promise.all([
      byos
        ? listCampaigns({
            workspaceId: ctx.workspaceId,
            channel,
            status,
            storageOrgId: storageOrg?.orgId,
            workspaceSlug: ctx.workspaceSlug,
          })
        : Promise.resolve([]),
      getConnectedSocialTargets(
        ctx.workspaceId,
        storageOrg?.email ?? ctx.email
      ),
    ]);

    return NextResponse.json({
      ok: true,
      storageConnected: Boolean(byos),
      campaigns,
      connectedTargets,
    });
  } catch (err) {
    return handleApiError(err, "campaigns.list");
  }
}

export async function POST(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);

    const body = await request.json().catch(() => ({}));
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid campaign payload.",
        },
        { status: 400 }
      );
    }

    const campaign = await createCampaign({
      workspaceId: ctx.workspaceId,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
      ...parsed.data,
    });

    return NextResponse.json({ ok: true, campaign }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "campaigns.create");
  }
}

export async function PATCH(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const body = await request.json().catch(() => ({}));
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid status update.",
        },
        { status: 400 }
      );
    }

    const { id, ...rest } = parsed.data;
    const campaign = await updateCampaign({
      workspaceId: ctx.workspaceId,
      campaignId: id,
      storageOrgId: storageOrg?.orgId,
      workspaceSlug: ctx.workspaceSlug,
      ...rest,
    });

    if (!campaign) {
      return NextResponse.json(
        { ok: false, error: "Campaign not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, campaign });
  } catch (err) {
    return handleApiError(err, "campaigns.update");
  }
}

export async function DELETE(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Campaign id is required." },
        { status: 400 }
      );
    }

    const deleted = await deleteCampaign({
      workspaceId: ctx.workspaceId,
      campaignId: id,
      storageOrgId: storageOrg?.orgId,
      workspaceSlug: ctx.workspaceSlug,
    });
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return handleApiError(err, "campaigns.delete");
  }
}

