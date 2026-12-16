import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteCreativeAsset,
  listCreativeAssets,
  promoteAssetsToLibrary,
  uploadCreativeAsset,
  type CreativeAssetKind,
} from "@/Backend/Creative Studio";
import { getClientByosDbContext } from "@/Backend/DB/clientByosDb";
import { handleApiError } from "@/Backend/Meta/httpError";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

export async function GET(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const kind = (url.searchParams.get("kind") || "all") as
      | CreativeAssetKind
      | "all";

    const byos = await getClientByosDbContext({
      storageOrgId: storageOrg?.orgId,
      workspaceId: ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
    });

    const assets = byos
      ? await listCreativeAssets(ctx.workspaceId, kind, {
          storageOrgId: storageOrg?.orgId,
          workspaceSlug: ctx.workspaceSlug,
        })
      : [];

    return NextResponse.json({
      ok: true,
      storageConnected: Boolean(byos),
      assets,
    });
  } catch (err) {
    return handleApiError(err, "creative.assets.list");
  }
}

export async function POST(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "Please attach an image, video, or GIF file." },
        { status: 400 }
      );
    }

    const rawWidth = Number(formData.get("width"));
    const rawHeight = Number(formData.get("height"));
    const rawAspectRatio = Number(formData.get("aspectRatio"));

    const asset = await uploadCreativeAsset({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
      file,
      width: Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : undefined,
      height: Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : undefined,
      aspectRatio:
        Number.isFinite(rawAspectRatio) && rawAspectRatio > 0
          ? rawAspectRatio
          : undefined,
    });

    return NextResponse.json({ ok: true, asset }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "creative.assets.upload");
  }
}

export async function PATCH(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      assetIds?: unknown;
    };
    const assetIds = Array.isArray(body.assetIds)
      ? body.assetIds.filter((v): v is string => typeof v === "string")
      : [];

    if (assetIds.length === 0) {
      return NextResponse.json(
        { ok: false, error: "assetIds array is required." },
        { status: 400 }
      );
    }

    const count = await promoteAssetsToLibrary({
      workspaceId: ctx.workspaceId,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      workspaceSlug: ctx.workspaceSlug,
      assetIds,
    });

    return NextResponse.json({ ok: true, addedCount: count });
  } catch (err) {
    return handleApiError(err, "creative.assets.promote");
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
        { ok: false, error: "Asset id is required." },
        { status: 400 }
      );
    }

    const deleted = await deleteCreativeAsset({
      workspaceId: ctx.workspaceId,
      assetId: id,
      storageOrgId: storageOrg?.orgId,
      workspaceSlug: ctx.workspaceSlug,
    });
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return handleApiError(err, "creative.assets.delete");
  }
}
