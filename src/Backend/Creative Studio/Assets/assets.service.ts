import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import {
  deleteWorkspaceMediaAsset,
  sanitizeMediaAsset,
  saveUploadedMediaFile,
} from "@/Backend/Media/storage";
import { storageRouter } from "@/Backend/Storage/core";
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
  kind?: CreativeAssetKind | "all"
): Promise<CreativeAssetItem[]> {
  if (!isMongoConfigured() || !ObjectId.isValid(workspaceId)) {
    return [];
  }

  const { mediaAssets } = await getCollections();
  const docs = await mediaAssets
    .find({
      workspaceId: new ObjectId(workspaceId),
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

export async function uploadCreativeAsset(params: {
  workspaceId: string;
  userId: string;
  storageOrgId: string;
  file: File;
  width?: number;
  height?: number;
  aspectRatio?: number;
}): Promise<CreativeAssetItem> {
  const saved = await saveUploadedMediaFile({
    workspaceId: params.workspaceId,
    userId: params.userId,
    file: params.file,
    width: params.width,
    height: params.height,
    aspectRatio: params.aspectRatio,
  });

  const item: CreativeAssetItem = {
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
  assetIds: string[];
}): Promise<number> {
  if (!isMongoConfigured() || !ObjectId.isValid(params.workspaceId)) {
    return 0;
  }

  const validIds = params.assetIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validIds.length === 0) return 0;

  const { mediaAssets } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const result = await mediaAssets.updateMany(
    { _id: { $in: validIds }, workspaceId: wsId },
    { $set: { inAssetsLibrary: true } }
  );

  const docs = await mediaAssets
    .find({ _id: { $in: validIds }, workspaceId: wsId })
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
}): Promise<boolean> {
  return deleteWorkspaceMediaAsset(params.workspaceId, params.assetId);
}

