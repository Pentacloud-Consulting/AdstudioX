import { Readable } from "stream";
import { ObjectId } from "mongodb";
import type { drive_v3 } from "googleapis";
import type { MediaAssetDoc } from "@/Backend/DB/models";
import { getPublicAppOrigin } from "@/Backend/Config/env";
import { signMediaAccess } from "@/Backend/Security/crypto";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";
import {
  getSharedControlPlaneDb,
  readLocalVaultFile,
} from "@/Backend/Storage/shared/controlPlane.store";
import {
  CONTROL_PLANE_COLLECTIONS,
  DRIVE_REQUEST_TIMEOUT_MS,
  LOCAL_VAULT_FILE_PATH,
} from "../config/constants";
import { getDrivePublicMetadata } from "../models/connector.model";
import type { DriveConnectorRecord } from "../types/drive.types";
import { escapeDriveQueryLiteral } from "../utils/folder.util";
import { getDriveClientForOrg } from "./drive.service";
import { ensureFolderPath } from "./folder.service";

export type DriveAppFolder = "campaigns" | "templates" | "assets";

interface DriveAssetMetaPayload {
  id: string;
  workspaceId: string;
  userId: string;
  kind: "image" | "video" | "gif";
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  aspectRatio?: number;
  driveFileId: string;
  createdAt: string;
}

function buildSignedPreviewUrl(assetId: string): string {
  const origin = getPublicAppOrigin();
  const { exp, sig } = signMediaAccess(assetId, 7200);
  return `${origin}/api/media/${assetId}/raw?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

/**
 * Resolves the first connected Google Drive orgId from explicit candidates
 * or the authenticated session's storage org.
 */
export async function resolveConnectedDriveOrg(params?: {
  storageOrgId?: string;
  workspaceSlug?: string;
  workspaceId?: string;
}): Promise<string | null> {
  const candidates: string[] = [];
  if (params?.storageOrgId) candidates.push(params.storageOrgId);
  if (params?.workspaceSlug) candidates.push(params.workspaceSlug);
  if (params?.workspaceId) candidates.push(params.workspaceId);

  try {
    const auth = await getAuthenticatedStorageOrg();
    if (auth?.orgId && !candidates.includes(auth.orgId)) {
      candidates.push(auth.orgId);
    }
  } catch {
    // No request scope
  }

  for (const orgId of candidates) {
    try {
      const meta = await getDrivePublicMetadata(orgId);
      if (meta && meta.status === "connected") {
        return orgId;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Lists all orgIds that currently have a connected Google Drive vault.
 */
export async function listAllConnectedDriveOrgs(): Promise<string[]> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    const rows = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .find({ status: "connected" }, { projection: { orgId: 1 } })
      .toArray();
    return rows.map((r) => r.orgId).filter(Boolean);
  }

  const store = await readLocalVaultFile<{
    connectors: Record<string, DriveConnectorRecord>;
  }>(LOCAL_VAULT_FILE_PATH, () => ({ connectors: {} }));
  return Object.values(store.connectors)
    .filter((c) => c.status === "connected")
    .map((c) => c.orgId);
}

async function getAppFolderId(
  orgId: string,
  folder: DriveAppFolder
): Promise<{ drive: drive_v3.Drive; folderId: string }> {
  const { drive, rootFolderId } = await getDriveClientForOrg(orgId);
  const folderId = await ensureFolderPath(orgId, drive, rootFolderId, [folder]);
  return { drive, folderId };
}

async function downloadDriveJsonFile<T>(
  drive: drive_v3.Drive,
  fileId: string
): Promise<T | null> {
  try {
    const res = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "arraybuffer", timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );
    const buf = Buffer.from(res.data as ArrayBuffer);
    return JSON.parse(buf.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export async function saveDriveJsonRecord(
  orgId: string,
  folder: "campaigns" | "templates",
  id: string,
  data: Record<string, unknown>
): Promise<void> {
  const { drive, folderId } = await getAppFolderId(orgId, folder);
  const body = JSON.stringify(data, null, 2);

  const existingRes = await drive.files.list(
    {
      q: `appProperties has { key='adstudiox_id' and value='${escapeDriveQueryLiteral(
        id
      )}' } and '${escapeDriveQueryLiteral(
        folderId
      )}' in parents and trashed = false`,
      fields: "files(id)",
      pageSize: 1,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const existingId = existingRes.data.files?.[0]?.id;
  if (existingId) {
    await drive.files.update(
      {
        fileId: existingId,
        media: {
          mimeType: "application/json",
          body: Readable.from([body]),
        },
      },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );
    return;
  }

  await drive.files.create(
    {
      requestBody: {
        name: `${id}.json`,
        parents: [folderId],
        mimeType: "application/json",
        appProperties: {
          adstudiox_id: id,
          adstudiox_type: folder,
        },
      },
      media: {
        mimeType: "application/json",
        body: Readable.from([body]),
      },
      fields: "id",
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );
}

export async function listDriveJsonRecords<T extends { createdAt?: string }>(
  orgId: string,
  folder: "campaigns" | "templates"
): Promise<T[]> {
  const { drive, folderId } = await getAppFolderId(orgId, folder);
  const listRes = await drive.files.list(
    {
      q: `'${escapeDriveQueryLiteral(
        folderId
      )}' in parents and mimeType = 'application/json' and trashed = false`,
      fields: "files(id, name)",
      pageSize: 100,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const files = listRes.data.files ?? [];
  const results: T[] = [];
  const concurrency = 5;
  for (let i = 0; i < files.length; i += concurrency) {
    const batch = files.slice(i, i + concurrency);
    const loaded = await Promise.all(
      batch.map((f) =>
        f.id ? downloadDriveJsonFile<T>(drive, f.id) : Promise.resolve(null)
      )
    );
    for (const item of loaded) {
      if (item) results.push(item);
    }
  }

  return results.sort((a, b) =>
    String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))
  );
}

export async function getDriveJsonRecord<T>(
  orgId: string,
  folder: "campaigns" | "templates",
  id: string
): Promise<T | null> {
  const { drive, folderId } = await getAppFolderId(orgId, folder);
  const listRes = await drive.files.list(
    {
      q: `appProperties has { key='adstudiox_id' and value='${escapeDriveQueryLiteral(
        id
      )}' } and '${escapeDriveQueryLiteral(
        folderId
      )}' in parents and trashed = false`,
      fields: "files(id)",
      pageSize: 1,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const fileId = listRes.data.files?.[0]?.id;
  if (!fileId) return null;
  return downloadDriveJsonFile<T>(drive, fileId);
}

export async function deleteDriveRecordById(
  orgId: string,
  folder: DriveAppFolder,
  id: string
): Promise<boolean> {
  const { drive, folderId } = await getAppFolderId(orgId, folder);
  const listRes = await drive.files.list(
    {
      q: `appProperties has { key='adstudiox_id' and value='${escapeDriveQueryLiteral(
        id
      )}' } and '${escapeDriveQueryLiteral(
        folderId
      )}' in parents and trashed = false`,
      fields: "files(id)",
      pageSize: 10,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const files = listRes.data.files ?? [];
  if (files.length === 0) return false;

  await Promise.all(
    files.map((f) =>
      f.id
        ? drive.files.delete(
            { fileId: f.id },
            { timeout: DRIVE_REQUEST_TIMEOUT_MS }
          )
        : Promise.resolve()
    )
  );
  return true;
}

export async function uploadDriveAssetFile(
  orgId: string,
  params: {
    assetId: string;
    workspaceId: string;
    userId: string;
    kind: "image" | "video" | "gif";
    originalName: string;
    mimeType: string;
    buffer: Buffer;
    width?: number;
    height?: number;
    aspectRatio?: number;
    createdAt?: string;
  }
): Promise<DriveAssetMetaPayload> {
  const { drive, folderId } = await getAppFolderId(orgId, "assets");
  const createdAt = params.createdAt ?? new Date().toISOString();

  const binaryRes = await drive.files.create(
    {
      requestBody: {
        name: params.originalName,
        parents: [folderId],
        mimeType: params.mimeType,
        appProperties: {
          adstudiox_id: params.assetId,
          adstudiox_type: "asset_binary",
        },
      },
      media: {
        mimeType: params.mimeType,
        body: Readable.from([params.buffer]),
      },
      fields: "id",
    },
    { timeout: 60000 }
  );

  const driveFileId = binaryRes.data.id ?? "";
  const meta: DriveAssetMetaPayload = {
    id: params.assetId,
    workspaceId: params.workspaceId,
    userId: params.userId,
    kind: params.kind,
    originalName: params.originalName,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    ...(params.width ? { width: params.width } : {}),
    ...(params.height ? { height: params.height } : {}),
    ...(params.aspectRatio ? { aspectRatio: params.aspectRatio } : {}),
    driveFileId,
    createdAt,
  };

  await drive.files.create(
    {
      requestBody: {
        name: `${params.assetId}.meta.json`,
        parents: [folderId],
        mimeType: "application/json",
        appProperties: {
          adstudiox_id: params.assetId,
          adstudiox_type: "asset_meta",
        },
      },
      media: {
        mimeType: "application/json",
        body: Readable.from([JSON.stringify(meta, null, 2)]),
      },
      fields: "id",
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  return meta;
}

export async function listDriveAssets(orgId: string): Promise<
  Array<{
    id: string;
    kind: "image" | "video" | "gif";
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    previewUrl: string;
    width?: number;
    height?: number;
    aspectRatio?: number;
    createdAt: string;
  }>
> {
  const { drive, folderId } = await getAppFolderId(orgId, "assets");
  const listRes = await drive.files.list(
    {
      q: `appProperties has { key='adstudiox_type' and value='asset_meta' } and '${escapeDriveQueryLiteral(
        folderId
      )}' in parents and trashed = false`,
      fields: "files(id)",
      pageSize: 100,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const files = listRes.data.files ?? [];
  const items: DriveAssetMetaPayload[] = [];
  const concurrency = 5;
  for (let i = 0; i < files.length; i += concurrency) {
    const batch = files.slice(i, i + concurrency);
    const loaded = await Promise.all(
      batch.map((f) =>
        f.id
          ? downloadDriveJsonFile<DriveAssetMetaPayload>(drive, f.id)
          : Promise.resolve(null)
      )
    );
    for (const item of loaded) {
      if (item && item.id) items.push(item);
    }
  }

  return items
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((m) => ({
      id: m.id,
      kind: m.kind,
      originalName: m.originalName,
      mimeType: m.mimeType,
      sizeBytes: m.sizeBytes,
      previewUrl: buildSignedPreviewUrl(m.id),
      ...(m.width ? { width: m.width } : {}),
      ...(m.height ? { height: m.height } : {}),
      ...(m.aspectRatio ? { aspectRatio: m.aspectRatio } : {}),
      createdAt: m.createdAt,
    }));
}

export async function getDriveAssetAsMediaDoc(
  orgId: string,
  assetId: string
): Promise<MediaAssetDoc | null> {
  const { drive, folderId } = await getAppFolderId(orgId, "assets");
  const listRes = await drive.files.list(
    {
      q: `appProperties has { key='adstudiox_id' and value='${escapeDriveQueryLiteral(
        assetId
      )}' } and appProperties has { key='adstudiox_type' and value='asset_meta' } and '${escapeDriveQueryLiteral(
        folderId
      )}' in parents and trashed = false`,
      fields: "files(id)",
      pageSize: 1,
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const metaFileId = listRes.data.files?.[0]?.id;
  if (!metaFileId) return null;

  const meta = await downloadDriveJsonFile<DriveAssetMetaPayload>(
    drive,
    metaFileId
  );
  if (!meta) return null;

  return {
    _id: ObjectId.isValid(meta.id) ? new ObjectId(meta.id) : new ObjectId(),
    workspaceId: ObjectId.isValid(meta.workspaceId)
      ? new ObjectId(meta.workspaceId)
      : new ObjectId(),
    uploadedByUserId: ObjectId.isValid(meta.userId)
      ? new ObjectId(meta.userId)
      : new ObjectId(),
    storageKey: `gdrive:${orgId}:${meta.driveFileId}`,
    originalName: meta.originalName,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    mediaType: meta.kind === "video" ? "video" : "image",
    ...(meta.width ? { width: meta.width } : {}),
    ...(meta.height ? { height: meta.height } : {}),
    ...(meta.aspectRatio ? { aspectRatio: meta.aspectRatio } : {}),
    createdAt: new Date(meta.createdAt),
  };
}

export async function readDriveBinaryByFileId(
  orgId: string,
  driveFileId: string
): Promise<Buffer | null> {
  try {
    const { drive } = await getDriveClientForOrg(orgId);
    const res = await drive.files.get(
      { fileId: driveFileId, alt: "media" },
      { responseType: "arraybuffer", timeout: 60000 }
    );
    return Buffer.from(res.data as ArrayBuffer);
  } catch {
    return null;
  }
}

