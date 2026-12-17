import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { Collection, Db, GridFSBucket, ObjectId } from "mongodb";
import {
  getMediaStorageDir,
  getPublicAppOrigin,
} from "@/Backend/Config/env";
import {
  findActiveClientByosDbByCollectionMatch,
  getClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import { getCollections, MediaAssetDoc } from "@/Backend/DB/models";
import { signMediaAccess, verifyMediaAccess } from "@/Backend/Security/crypto";
import {
  getDriveAssetAsMediaDoc,
  listAllConnectedDriveOrgs,
  readDriveBinaryByFileId,
} from "@/Backend/Storage/Google Drive";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_INSTAGRAM_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB (Meta IG limit)
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

interface AllowedFormat {
  mimeType: string;
  extensions: string[];
  mediaType: "image" | "video";
  maxBytes: number;
}

const ALLOWED_FORMATS: AllowedFormat[] = [
  {
    mimeType: "image/jpeg",
    extensions: [".jpg", ".jpeg"],
    mediaType: "image",
    maxBytes: MAX_IMAGE_BYTES,
  },
  {
    mimeType: "image/png",
    extensions: [".png"],
    mediaType: "image",
    maxBytes: MAX_IMAGE_BYTES,
  },
  {
    mimeType: "image/webp",
    extensions: [".webp"],
    mediaType: "image",
    maxBytes: MAX_IMAGE_BYTES,
  },
  {
    mimeType: "image/gif",
    extensions: [".gif"],
    mediaType: "image",
    maxBytes: MAX_IMAGE_BYTES,
  },
  {
    mimeType: "video/mp4",
    extensions: [".mp4"],
    mediaType: "video",
    maxBytes: MAX_VIDEO_BYTES,
  },
  {
    mimeType: "video/quicktime",
    extensions: [".mov"],
    mediaType: "video",
    maxBytes: MAX_VIDEO_BYTES,
  },
];

function detectFormatFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  // GIF: GIF87a or GIF89a
  const gifSig = buf.subarray(0, 6).toString("ascii");
  if (gifSig === "GIF87a" || gifSig === "GIF89a") {
    return "image/gif";
  }
  // ISO BMFF (MP4 / MOV): ....ftyp
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand === "qt  ") return "video/quicktime";
    return "video/mp4";
  }
  return null;
}

export interface SanitizedMediaAsset {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: "image" | "video";
  previewUrl: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  createdAt: string;
}

export function sanitizeMediaAsset(doc: MediaAssetDoc): SanitizedMediaAsset {
  const id = doc._id!.toHexString();
  return {
    id,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    mediaType: doc.mediaType,
    previewUrl: `/api/media/${id}`,
    ...(typeof doc.width === "number" && doc.width > 0 ? { width: doc.width } : {}),
    ...(typeof doc.height === "number" && doc.height > 0 ? { height: doc.height } : {}),
    ...(typeof doc.aspectRatio === "number" && doc.aspectRatio > 0
      ? { aspectRatio: doc.aspectRatio }
      : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function saveUploadedMediaFile(params: {
  workspaceId: string;
  userId: string;
  file: File;
  width?: number;
  height?: number;
  aspectRatio?: number;
  inAssetsLibrary?: boolean;
  targetCollection?: Collection<MediaAssetDoc>;
  targetDb?: Db;
}): Promise<SanitizedMediaAsset> {
  const originalName = params.file.name || "upload";
  const ext = path.extname(originalName).toLowerCase();
  const claimedMime = (params.file.type || "").toLowerCase();
  const arrayBuffer = await params.file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length === 0) {
    throw new Error(`Uploaded file "${originalName}" is empty.`);
  }

  const detectedMime = detectFormatFromMagicBytes(buffer);
  const effectiveMime = detectedMime || claimedMime;

  const format = ALLOWED_FORMATS.find(
    (f) => f.mimeType === effectiveMime || (ext && f.extensions.includes(ext))
  );

  if (!format) {
    throw new Error(
      `Unsupported file format for "${originalName}". Allowed formats: JPG, PNG, WebP, GIF, MP4, MOV.`
    );
  }

  // Ensure binary magic bytes are consistent with the allowed format
  if (!detectedMime) {
    throw new Error(
      `File "${originalName}" failed media signature validation.`
    );
  }

  if (buffer.length > format.maxBytes) {
    const maxMb = Math.round(format.maxBytes / (1024 * 1024));
    throw new Error(
      `File "${originalName}" exceeds the ${maxMb} MB limit for ${format.mediaType} uploads.`
    );
  }

  const safeExt = format.extensions[0];
  const storageKey = `${crypto.randomUUID()}${safeExt}`;
  try {
    const dir = getMediaStorageDir();
    await fs.mkdir(dir, { recursive: true });
    const destPath = path.join(dir, storageKey);
    await fs.writeFile(destPath, buffer);
  } catch {
    // Allow GridFS-only environments (e.g., read-only serverless disk)
  }

  let gridfsFileId: string | undefined;
  if (params.targetDb) {
    const bucket = new GridFSBucket(params.targetDb, {
      bucketName: "media_files",
    });
    gridfsFileId = await new Promise<string>((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(storageKey, {
        metadata: {
          originalName: path.basename(originalName).slice(0, 180),
          mimeType: format.mimeType,
          workspaceId: params.workspaceId,
        },
      });
      uploadStream.on("error", reject);
      uploadStream.on("finish", () => resolve(uploadStream.id.toHexString()));
      uploadStream.end(buffer);
    });
  }

  const validWidth =
    typeof params.width === "number" && Number.isFinite(params.width) && params.width > 0
      ? Math.round(params.width)
      : undefined;
  const validHeight =
    typeof params.height === "number" && Number.isFinite(params.height) && params.height > 0
      ? Math.round(params.height)
      : undefined;
  const validAspectRatio =
    typeof params.aspectRatio === "number" &&
    Number.isFinite(params.aspectRatio) &&
    params.aspectRatio > 0
      ? params.aspectRatio
      : validWidth && validHeight
        ? validWidth / validHeight
        : undefined;

  const mediaAssets =
    params.targetCollection ?? (await getCollections()).mediaAssets;
  const now = new Date();
  const doc: MediaAssetDoc = {
    workspaceId: new ObjectId(params.workspaceId),
    uploadedByUserId: new ObjectId(params.userId),
    storageKey,
    ...(gridfsFileId ? { gridfsFileId } : {}),
    originalName: path.basename(originalName).slice(0, 180),
    mimeType: format.mimeType,
    sizeBytes: buffer.length,
    mediaType: format.mediaType,
    ...(validWidth ? { width: validWidth } : {}),
    ...(validHeight ? { height: validHeight } : {}),
    ...(validAspectRatio ? { aspectRatio: validAspectRatio } : {}),
    ...(typeof params.inAssetsLibrary === "boolean"
      ? { inAssetsLibrary: params.inAssetsLibrary }
      : {}),
    createdAt: now,
  };

  const res = await mediaAssets.insertOne(doc);
  return sanitizeMediaAsset({ ...doc, _id: res.insertedId });
}

export async function getWorkspaceMediaAssets(
  workspaceId: string,
  assetIds: string[]
): Promise<MediaAssetDoc[]> {
  const validIds = assetIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validIds.length === 0) return [];

  const { mediaAssets } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  let docs = await mediaAssets
    .find({ _id: { $in: validIds }, workspaceId: wsId })
    .toArray();

  // Also check active client BYOS MongoDB media_assets when connected
  if (docs.length < validIds.length) {
    const byos = await getClientByosDbContext({ workspaceId }).catch(() => null);
    if (byos) {
      const missingIds = validIds.filter(
        (id) => !docs.some((d) => d._id?.equals(id))
      );
      const allowedWsIds =
        byos.acceptedWorkspaceObjectIds.length > 0
          ? byos.acceptedWorkspaceObjectIds
          : [wsId];
      const byosDocs = await byos.db
        .collection<MediaAssetDoc>("media_assets")
        .find({ _id: { $in: missingIds }, workspaceId: { $in: allowedWsIds } })
        .toArray();
      docs = [...docs, ...byosDocs];
    }
  }

  // Preserve requested ordering and ensure every requested asset belongs to workspace
  const map = new Map(docs.map((d) => [d._id!.toHexString(), d]));
  const ordered: MediaAssetDoc[] = [];
  for (const id of assetIds) {
    const found = map.get(id);
    if (!found) {
      throw new Error(
        `Media asset "${id}" was not found in the active workspace.`
      );
    }
    ordered.push(found);
  }
  return ordered;
}

async function readFromGridFsBucket(
  db: Db,
  opts: { gridfsFileId?: string; storageKey: string }
): Promise<Buffer | null> {
  const bucket = new GridFSBucket(db, { bucketName: "media_files" });
  let targetId: ObjectId | null =
    opts.gridfsFileId && ObjectId.isValid(opts.gridfsFileId)
      ? new ObjectId(opts.gridfsFileId)
      : null;

  if (!targetId) {
    const fileDoc = await db
      .collection<{ _id: ObjectId }>("media_files.files")
      .findOne({ filename: path.basename(opts.storageKey) }, { projection: { _id: 1 } });
    if (fileDoc?._id) {
      targetId = fileDoc._id;
    }
  }

  if (!targetId) return null;

  return new Promise<Buffer | null>((resolve) => {
    const chunks: Buffer[] = [];
    const stream = bucket.openDownloadStream(targetId!);
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", () => resolve(null));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  }).catch(() => null);
}

export async function readMediaAssetBytes(
  asset: MediaAssetDoc,
  options?: { workspaceId?: string; byosDb?: Db | null }
): Promise<Buffer> {
  if (asset.storageKey.startsWith("gdrive:")) {
    const [, orgId, driveFileId] = asset.storageKey.split(":");
    if (orgId && driveFileId) {
      const driveBuf = await readDriveBinaryByFileId(orgId, driveFileId);
      if (driveBuf) return driveBuf;
    }
  }

  const safeKey = path.basename(asset.storageKey);
  const fullPath = path.join(getMediaStorageDir(), safeKey);
  try {
    return await fs.readFile(fullPath);
  } catch {
    // Fall back to client BYOS MongoDB GridFS
  }

  let db = options?.byosDb ?? null;
  if (!db && options?.workspaceId) {
    const byos = await getClientByosDbContext({
      workspaceId: options.workspaceId,
    }).catch(() => null);
    db = byos?.db ?? null;
  }
  if (!db && asset._id) {
    db = await findActiveClientByosDbByCollectionMatch("media_assets", {
      _id: asset._id,
    }).catch(() => null);
  }

  if (db) {
    const buf = await readFromGridFsBucket(db, {
      gridfsFileId: asset.gridfsFileId,
      storageKey: safeKey,
    });
    if (buf) return buf;
  }

  throw new Error(`Media file "${safeKey}" is unavailable on disk or MongoDB.`);
}

export async function readMediaFileBuffer(
  storageKey: string,
  options?: { workspaceId?: string; byosDb?: Db | null }
): Promise<Buffer> {
  const safeKey = path.basename(storageKey);
  const fullPath = path.join(getMediaStorageDir(), safeKey);
  try {
    return await fs.readFile(fullPath);
  } catch {
    // Fall back to client BYOS MongoDB GridFS
  }

  let db = options?.byosDb ?? null;
  if (!db && options?.workspaceId) {
    const byos = await getClientByosDbContext({
      workspaceId: options.workspaceId,
    }).catch(() => null);
    db = byos?.db ?? null;
  }
  if (!db) {
    db = await findActiveClientByosDbByCollectionMatch("media_assets", {
      storageKey: safeKey,
    }).catch(() => null);
  }

  if (db) {
    const buf = await readFromGridFsBucket(db, { storageKey: safeKey });
    if (buf) return buf;
  }

  throw new Error(`Media file "${safeKey}" is unavailable.`);
}

export async function getMediaFilePath(
  storageKey: string
): Promise<{ fullPath: string; sizeBytes: number }> {
  const safeKey = path.basename(storageKey);
  const fullPath = path.join(getMediaStorageDir(), safeKey);
  const stat = await fs.stat(fullPath);
  return { fullPath, sizeBytes: stat.size };
}

export async function deleteWorkspaceMediaAsset(
  workspaceId: string,
  assetId: string,
  options?: {
    targetCollection?: Collection<MediaAssetDoc>;
    targetDb?: Db;
    acceptedWorkspaceObjectIds?: ObjectId[];
  }
): Promise<boolean> {
  if (!ObjectId.isValid(assetId)) return false;
  const mediaAssets =
    options?.targetCollection ?? (await getCollections()).mediaAssets;
  const wsId = new ObjectId(workspaceId);
  const wsFilter =
    options?.acceptedWorkspaceObjectIds &&
    options.acceptedWorkspaceObjectIds.length > 0
      ? { $in: options.acceptedWorkspaceObjectIds }
      : wsId;
  const doc = await mediaAssets.findOneAndDelete({
    _id: new ObjectId(assetId),
    workspaceId: wsFilter,
  });
  if (!doc) return false;

  if (options?.targetDb) {
    try {
      const bucket = new GridFSBucket(options.targetDb, {
        bucketName: "media_files",
      });
      if (doc.gridfsFileId && ObjectId.isValid(doc.gridfsFileId)) {
        await bucket.delete(new ObjectId(doc.gridfsFileId));
      } else {
        const fileDoc = await options.targetDb
          .collection<{ _id: ObjectId }>("media_files.files")
          .findOne({ filename: path.basename(doc.storageKey) }, { projection: { _id: 1 } });
        if (fileDoc?._id) {
          await bucket.delete(fileDoc._id);
        }
      }
    } catch {
      // GridFS file already removed or absent
    }
  }

  try {
    const fullPath = path.join(
      getMediaStorageDir(),
      path.basename(doc.storageKey)
    );
    await fs.unlink(fullPath);
  } catch {
    // File already removed from disk
  }
  return true;
}

export function buildSignedMetaMediaUrl(
  assetId: string,
  requestOrigin?: string
): { url: string; isPublicHttps: boolean } {
  const origin = getPublicAppOrigin(requestOrigin);
  const { exp, sig } = signMediaAccess(assetId, 7200);
  const url = `${origin}/api/media/${assetId}/raw?exp=${exp}&sig=${encodeURIComponent(
    sig
  )}`;
  const parsed = new URL(url);
  const isLocal =
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "0.0.0.0";
  const isPublicHttps = parsed.protocol === "https:" && !isLocal;
  return { url, isPublicHttps };
}

export async function resolveSignedMediaAsset(
  assetId: string,
  expStr: string | null,
  sig: string | null
): Promise<MediaAssetDoc | null> {
  if (!ObjectId.isValid(assetId)) return null;
  if (!verifyMediaAccess(assetId, expStr, sig)) return null;
  const { mediaAssets } = await getCollections();
  const existing = await mediaAssets.findOne({ _id: new ObjectId(assetId) });
  if (existing) return existing;

  const byosDb = await findActiveClientByosDbByCollectionMatch("media_assets", {
    _id: new ObjectId(assetId),
  }).catch(() => null);
  if (byosDb) {
    const doc = await byosDb
      .collection<MediaAssetDoc>("media_assets")
      .findOne({ _id: new ObjectId(assetId) });
    if (doc) return doc;
  }

  const driveOrgs = await listAllConnectedDriveOrgs().catch(() => []);
  for (const orgId of driveOrgs) {
    const driveDoc = await getDriveAssetAsMediaDoc(orgId, assetId).catch(
      () => null
    );
    if (driveDoc) return driveDoc;
  }
  return null;
}

