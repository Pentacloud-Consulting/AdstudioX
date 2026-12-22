import type { drive_v3 } from "googleapis";
import { DRIVE_REQUEST_TIMEOUT_MS } from "../config/constants";
import type { DriveFolderSummary } from "../types/drive.types";
import { DriveConnectorError, mapDriveApiError } from "../utils/errors";
import {
  escapeDriveQueryLiteral,
  validateDriveFolderId,
  validateDriveFolderName,
} from "../utils/folder.util";

declare global {
  var __adstudioxDriveFolderCache: Map<string, Map<string, string>> | undefined;
  var __adstudioxDriveFolderLocks: Map<string, Promise<string>> | undefined;
}

function getOrgFolderCache(orgId: string): Map<string, string> {
  if (!globalThis.__adstudioxDriveFolderCache) {
    globalThis.__adstudioxDriveFolderCache = new Map<string, Map<string, string>>();
  }
  let orgMap = globalThis.__adstudioxDriveFolderCache.get(orgId);
  if (!orgMap) {
    orgMap = new Map<string, string>();
    globalThis.__adstudioxDriveFolderCache.set(orgId, orgMap);
  }
  return orgMap;
}

function getLockMap(): Map<string, Promise<string>> {
  if (!globalThis.__adstudioxDriveFolderLocks) {
    globalThis.__adstudioxDriveFolderLocks = new Map<string, Promise<string>>();
  }
  return globalThis.__adstudioxDriveFolderLocks;
}

export function clearFolderCacheForOrg(orgId: string): void {
  globalThis.__adstudioxDriveFolderCache?.delete(orgId);
}

async function findOrCreateSingleFolder(
  orgId: string,
  drive: drive_v3.Drive,
  parentId: string,
  folderName: string
): Promise<string> {
  const validName = validateDriveFolderName(folderName);
  const cacheKey = `${parentId}:${validName}`;
  const orgCache = getOrgFolderCache(orgId);
  const cachedId = orgCache.get(cacheKey);
  if (cachedId) {
    return cachedId;
  }

  const lockKey = `${orgId}:${cacheKey}`;
  const locks = getLockMap();
  const inFlight = locks.get(lockKey);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    try {
      const escapedName = escapeDriveQueryLiteral(validName);
      const escapedParent = escapeDriveQueryLiteral(parentId);
      const listRes = await drive.files.list(
        {
          q: `name = '${escapedName}' and '${escapedParent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
          fields: "files(id, name)",
          pageSize: 1,
        },
        { timeout: DRIVE_REQUEST_TIMEOUT_MS }
      );

      const existing = listRes.data.files?.[0];
      if (existing?.id) {
        orgCache.set(cacheKey, existing.id);
        return existing.id;
      }

      const created = await drive.files.create(
        {
          requestBody: {
            name: validName,
            mimeType: "application/vnd.google-apps.folder",
            parents: [parentId],
          },
          fields: "id, name",
        },
        { timeout: DRIVE_REQUEST_TIMEOUT_MS }
      );

      if (!created.data.id) {
        throw new DriveConnectorError(
          "FOLDER_NOT_FOUND",
          500,
          `Failed to create Google Drive folder "${validName}".`
        );
      }

      orgCache.set(cacheKey, created.data.id);
      return created.data.id;
    } catch (err) {
      throw mapDriveApiError(err);
    } finally {
      locks.delete(lockKey);
    }
  })();

  locks.set(lockKey, promise);
  return promise;
}

/**
 * Ensures nested folder hierarchy exists under rootId (e.g. ['drafts','2026','12','08']),
 * preventing duplicate creation under concurrent writes via per-path locks & caching.
 */
export async function ensureFolderPath(
  orgId: string,
  drive: drive_v3.Drive,
  rootId: string,
  segments: string[]
): Promise<string> {
  let currentParentId = validateDriveFolderId(rootId);
  for (const segment of segments) {
    currentParentId = await findOrCreateSingleFolder(
      orgId,
      drive,
      currentParentId,
      segment
    );
  }
  return currentParentId;
}

export async function listAppVisibleFolders(
  drive: drive_v3.Drive
): Promise<DriveFolderSummary[]> {
  try {
    const res = await drive.files.list(
      {
        q: "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
        fields: "files(id, name, modifiedTime)",
        orderBy: "modifiedTime desc",
        pageSize: 50,
      },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );

    return (res.data.files ?? [])
      .filter((f): f is { id: string; name: string; modifiedTime?: string | null } =>
        Boolean(f.id && f.name)
      )
      .map((f) => ({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime ?? null,
      }));
  } catch (err) {
    throw mapDriveApiError(err);
  }
}

export async function verifyRootFolderAccess(
  drive: drive_v3.Drive,
  folderId: string
): Promise<{ id: string; name: string }> {
  const validId = validateDriveFolderId(folderId);
  try {
    const res = await drive.files.get(
      {
        fileId: validId,
        fields: "id, name, mimeType, trashed",
      },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );

    if (
      res.data.trashed ||
      res.data.mimeType !== "application/vnd.google-apps.folder"
    ) {
      throw new DriveConnectorError(
        "FOLDER_NOT_FOUND",
        404,
        "Selected Google Drive folder is trashed or not a folder."
      );
    }

    return {
      id: res.data.id ?? validId,
      name: res.data.name ?? "adstudioX",
    };
  } catch (err) {
    throw mapDriveApiError(err);
  }
}
