import { ObjectId } from "mongodb";
import {
  ClientByosStorageRequiredError,
  getClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import type { MediaAssetDoc } from "@/Backend/DB/models";
import {
  buildSignedMetaMediaUrl,
  deleteWorkspaceMediaAsset,
  sanitizeMediaAsset,
  saveUploadedMediaFile,
} from "@/Backend/Media/storage";
import { storageRouter } from "@/Backend/Storage/core";
import {
  deleteDriveRecordById,
  listDriveAssets,
  resolveConnectedDriveOrg,
  uploadDriveAssetFile,
} from "@/Backend/Storage/Google Drive";
import type { CreativeAssetItem, CreativeAssetKind } from "./assets.types";

function detectAssetKind(mimeType: string, originalName: string): CreativeAssetKind {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = originalName.toLowerCase();
  if (lowerMime === "image/gif" || lowerName.endsWith(".gif")) {
    return "gif";
  }
  if (lowerMime.startsWith("video/")) {
    return "video";
  }
  return "image";
}

export async function listCreativeAssets(
  workspaceId: string,
  kind?: CreativeAssetKind | "all",
  options?: { storageOrgId?: string; workspaceSlug?: string }
): Promise<CreativeAssetItem[]> {
  if (!ObjectId.isValid(workspaceId)) {
    return [];
  }

  const byos = await getClientByosDbContext({
    storageOrgId: options?.storageOrgId,
    workspaceId,
    workspaceSlug: options?.workspaceSlug,
  });

  if (byos) {
    const mediaAssets = byos.db.collection<MediaAssetDoc>("media_assets");
    const wsFilter =
      byos.acceptedWorkspaceObjectIds.length > 0
        ? { $in: byos.acceptedWorkspaceObjectIds }
        : new ObjectId(workspaceId);

    const docs = await mediaAssets
      .find({
        workspaceId: wsFilter,
        inAssetsLibrary: { $ne: false },
      })
      .sort({ createdAt: -1 })
      .limit(120)
      .toArray();

    const mapped: CreativeAssetItem[] = docs.map((doc) => {
      const clean = sanitizeMediaAsset(doc);
      return {
        id: clean.id,
        kind: detectAssetKind(clean.mimeType, clean.originalName),
        originalName: clean.originalName,
        mimeType: clean.mimeType,
        sizeBytes: clean.sizeBytes,
        previewUrl: clean.previewUrl,
        ...(clean.width ? { width: clean.width } : {}),
        ...(clean.height ? { height: clean.height } : {}),
        ...(clean.aspectRatio ? { aspectRatio: clean.aspectRatio } : {}),
        createdAt: clean.createdAt,
      };
    });

    if (kind && kind !== "all") {
      return mapped.filter((item) => item.kind === kind);
    }
    return mapped;
  }

  const driveOrgId = await resolveConnectedDriveOrg({
    storageOrgId: options?.storageOrgId,
    workspaceId,
    workspaceSlug: options?.workspaceSlug,
  });
  if (!driveOrgId) {
    return [];
  }

  const driveAssets = await listDriveAssets(driveOrgId).catch(() => []);
  if (kind && kind !== "all") {
    return driveAssets.filter((item) => item.kind === kind);
  }
  return driveAssets;
}

export async function uploadCreativeAsset(params: {
  workspaceId: string;
  userId: string;
  storageOrgId: string;
  workspaceSlug?: string;
  file: File;
  width?: number;
  height?: number;
  aspectRatio?: number;
}): Promise<CreativeAssetItem> {
  const [byos, driveOrgId] = await Promise.all([
    getClientByosDbContext({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
    resolveConnectedDriveOrg({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
  ]);

  if (!byos && !driveOrgId) {
    throw new ClientByosStorageRequiredError(
      "No BYOS storage connected. Connect MongoDB or Google Drive under Storage first."
    );
  }

  let item: CreativeAssetItem;
  if (byos) {
    const saved = await saveUploadedMediaFile({
      workspaceId: params.workspaceId,
      userId: params.userId,
      file: params.file,
      width: params.width,
      height: params.height,
      aspectRatio: params.aspectRatio,
      targetCollection: byos.db.collection<MediaAssetDoc>("media_assets"),
      targetDb: byos.db,
    });

    item = {
      id: saved.id,
      kind: detectAssetKind(saved.mimeType, saved.originalName),
      originalName: saved.originalName,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      previewUrl: saved.previewUrl,
      ...(saved.width ? { width: saved.width } : {}),
      ...(saved.height ? { height: saved.height } : {}),
      ...(saved.aspectRatio ? { aspectRatio: saved.aspectRatio } : {}),
      createdAt: saved.createdAt,
    };
  } else {
    const assetId = new ObjectId().toHexString();
    const originalName = params.file.name || `asset-${assetId}`;
    const mimeType = params.file.type || "application/octet-stream";
    const kind = detectAssetKind(mimeType, originalName);
    const createdAt = new Date().toISOString();
    item = {
      id: assetId,
      kind,
      originalName,
      mimeType,
      sizeBytes: params.file.size,
      previewUrl: buildSignedMetaMediaUrl(assetId).url,
      ...(params.width ? { width: params.width } : {}),
      ...(params.height ? { height: params.height } : {}),
      ...(params.aspectRatio ? { aspectRatio: params.aspectRatio } : {}),
      createdAt,
    };
  }

  if (driveOrgId) {
    const buffer = Buffer.from(await params.file.arrayBuffer());
    await uploadDriveAssetFile(driveOrgId, {
      assetId: item.id,
      workspaceId: params.workspaceId,
      userId: params.userId,
      kind: item.kind,
      originalName: item.originalName,
      mimeType: item.mimeType,
      buffer,
      width: item.width,
      height: item.height,
      aspectRatio: item.aspectRatio,
      createdAt: item.createdAt,
    });
  }

  await storageRouter
    .write(
      params.storageOrgId,
      "draft",
      {
        payloadType: "creative_asset_manifest",
        ...item,
      },
      { id: item.id, timestamp: item.createdAt }
    )
    .catch(() => {});

  return item;
}

export async function promoteAssetsToLibrary(params: {
  workspaceId: string;
  storageOrgId: string;
  workspaceSlug?: string;
  assetIds: string[];
}): Promise<number> {
  if (!ObjectId.isValid(params.workspaceId)) {
    return 0;
  }

  const byos = await getClientByosDbContext({
    storageOrgId: params.storageOrgId,
    workspaceId: params.workspaceId,
    workspaceSlug: params.workspaceSlug,
  });
  if (!byos) {
    return 0;
  }

  const validIds = params.assetIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validIds.length === 0) return 0;

  const mediaAssets = byos.db.collection<MediaAssetDoc>("media_assets");
  const wsFilter =
    byos.acceptedWorkspaceObjectIds.length > 0
      ? { $in: byos.acceptedWorkspaceObjectIds }
      : new ObjectId(params.workspaceId);

  const result = await mediaAssets.updateMany(
    { _id: { $in: validIds }, workspaceId: wsFilter },
    { $set: { inAssetsLibrary: true } }
  );

  const docs = await mediaAssets
    .find({ _id: { $in: validIds }, workspaceId: wsFilter })
    .toArray();

  await Promise.all(
    docs.map((doc) => {
      const clean = sanitizeMediaAsset(doc);
      return storageRouter
        .write(
          params.storageOrgId,
          "draft",
          {
            payloadType: "creative_asset_manifest",
            id: clean.id,
            kind: detectAssetKind(clean.mimeType, clean.originalName),
            originalName: clean.originalName,
            mimeType: clean.mimeType,
            sizeBytes: clean.sizeBytes,
            previewUrl: clean.previewUrl,
            ...(clean.width ? { width: clean.width } : {}),
            ...(clean.height ? { height: clean.height } : {}),
            ...(clean.aspectRatio ? { aspectRatio: clean.aspectRatio } : {}),
            createdAt: clean.createdAt,
          },
          { id: clean.id, timestamp: clean.createdAt }
        )
        .catch(() => {});
    })
  );

  return result.modifiedCount || docs.length;
}

export async function deleteCreativeAsset(params: {
  workspaceId: string;
  assetId: string;
  storageOrgId?: string;
  workspaceSlug?: string;
}): Promise<boolean> {
  const [byos, driveOrgId] = await Promise.all([
    getClientByosDbContext({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
    resolveConnectedDriveOrg({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
  ]);

  if (!byos && !driveOrgId) {
    throw new ClientByosStorageRequiredError(
      "No BYOS storage connected. Connect MongoDB or Google Drive under Storage first."
    );
  }

  let deleted = false;
  if (byos) {
    deleted = await deleteWorkspaceMediaAsset(params.workspaceId, params.assetId, {
      targetCollection: byos.db.collection<MediaAssetDoc>("media_assets"),
      targetDb: byos.db,
      acceptedWorkspaceObjectIds: byos.acceptedWorkspaceObjectIds,
    });
  }

  if (driveOrgId) {
    const driveDeleted = await deleteDriveRecordById(
      driveOrgId,
      "assets",
      params.assetId
    ).catch(() => false);
    deleted = deleted || driveDeleted;
  }

  return deleted;
}
