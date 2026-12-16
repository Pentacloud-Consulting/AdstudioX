import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CHANNEL_ASPECT_PRESETS,
  createTemplate,
  deleteTemplate,
  listTemplates,
  type CreativeChannel,
} from "@/Backend/Creative Studio";
import { getClientByosDbContext } from "@/Backend/DB/clientByosDb";
import { handleApiError } from "@/Backend/Meta/httpError";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Template name is required.").max(100),
  channel: z.enum(["facebook", "instagram", "linkedin"]),
  presetId: z.string().trim().min(1),
  headline: z.string().trim().min(1, "Headline is required.").max(200),
  bodyCopy: z.string().trim().max(2000).default(""),
  ctaLabel: z.string().trim().max(60).default("Learn More"),
});

export async function GET(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const channel = (url.searchParams.get("channel") || "all") as
      | CreativeChannel
      | "all";

    const byos = await getClientByosDbContext({
      storageOrgId: storageOrg?.orgId,
      workspaceId: ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
    });

    const templates = byos
      ? await listTemplates({
          workspaceId: ctx.workspaceId,
          channel,
          storageOrgId: storageOrg?.orgId,
          workspaceSlug: ctx.workspaceSlug,
        })
      : [];

    return NextResponse.json({
      ok: true,
      storageConnected: Boolean(byos),
      presets: CHANNEL_ASPECT_PRESETS,
      templates,
    });
  } catch (err) {
    return handleApiError(err, "creative.templates.list");
  }
}

export async function POST(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const body = await request.json().catch(() => ({}));
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid template payload.",
        },
        { status: 400 }
      );
    }

    const template = await createTemplate({
      workspaceId: ctx.workspaceId,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
      ...parsed.data,
    });

    return NextResponse.json({ ok: true, template }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "creative.templates.create");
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
        { ok: false, error: "Template id is required." },
        { status: 400 }
      );
    }

    const deleted = await deleteTemplate({
      workspaceId: ctx.workspaceId,
      templateId: id,
      storageOrgId: storageOrg?.orgId,
      workspaceSlug: ctx.workspaceSlug,
    });

    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return handleApiError(err, "creative.templates.delete");
  }
}
