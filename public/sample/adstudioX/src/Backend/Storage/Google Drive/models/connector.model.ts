import crypto from "crypto";
import {
  CONTROL_PLANE_COLLECTIONS,
  DEFAULT_DRIVE_PATH_MAPPING,
  DEFAULT_DRIVE_WRITE_PIPELINE,
  DEFAULT_ROOT_FOLDER_NAME,
  LOCAL_VAULT_FILE_PATH,
} from "../config/constants";
import type {
  DriveAuditAction,
  DriveAuditLogEntry,
  DriveCheckItem,
  DriveConnectorPublicMetadata,
  DriveConnectorRecord,
  DriveConnectorStatus,
  DriveFolderMode,
  DriveOAuthStateRecord,
  DrivePaginatedLogsResult,
  DrivePathMapping,
  DriveWritePipeline,
} from "../types/drive.types";
import { maskGoogleEmail } from "../utils/folder.util";
import { DriveConnectorError } from "../utils/errors";
import {
  ensureCollectionIndex,
  getSharedControlPlaneDb,
  insertSharedAuditLog,
  querySharedAuditLogs,
  readLocalVaultFile,
  writeLocalVaultFile,
} from "../../shared/controlPlane.store";
import {
  SharedEncryptionError,
  decryptSecretString,
  encryptSecretString,
} from "../../shared/encryption.service";
import { maskStorageSecrets } from "../../shared/errors";

interface LocalDriveVaultStore {
  connectors: Record<string, DriveConnectorRecord>;
  oauthStates: Record<string, DriveOAuthStateRecord>;
  auditLogs: DriveAuditLogEntry[];
}

const createEmptyStore = (): LocalDriveVaultStore => ({
  connectors: {},
  oauthStates: {},
  auditLogs: [],
});

export function toDrivePublicMetadata(
  record: DriveConnectorRecord
): DriveConnectorPublicMetadata {
  return {
    orgId: record.orgId,
    googleAccountId: record.googleAccountId,
    maskedEmail: record.maskedEmail,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl,
    grantedScopes: record.grantedScopes,
    rootFolderMode: record.rootFolderMode,
    rootFolderId: record.rootFolderId,
    rootFolderName: record.rootFolderName,
    status: record.status,
    lastTestedAt: record.lastTestedAt,
    lastLatencyMs: record.lastLatencyMs,
    lastError: record.lastError,
    lastChecks: record.lastChecks,
    pathMapping: record.pathMapping,
    writePipeline: record.writePipeline,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function saveOAuthStateRecord(
  record: DriveOAuthStateRecord
): Promise<void> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.oauthStates,
      { nonce: 1 },
      true
    );
    await db
      .collection<DriveOAuthStateRecord>(CONTROL_PLANE_COLLECTIONS.oauthStates)
      .insertOne(record);
    return;
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  // Prune expired OAuth states cleanly
  const now = Date.now();
  for (const [key, item] of Object.entries(store.oauthStates)) {
    if (Date.parse(item.expiresAt) < now) {
      delete store.oauthStates[key];
    }
  }
  store.oauthStates[record.nonce] = record;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
}

export async function consumeOAuthStateRecord(
  nonce: string
): Promise<DriveOAuthStateRecord | null> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    const doc = await db
      .collection<DriveOAuthStateRecord>(CONTROL_PLANE_COLLECTIONS.oauthStates)
      .findOneAndDelete({ nonce }, { projection: { _id: 0 } });
    return doc ?? null;
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const found = store.oauthStates[nonce] ?? null;
  if (found) {
    delete store.oauthStates[nonce];
    await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  }
  return found;
}

export async function findDriveConnectorByOrg(
  orgId: string
): Promise<DriveConnectorRecord | null> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.connectors,
      { orgId: 1 },
      true
    );
    const doc = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOne({ orgId }, { projection: { _id: 0 } });
    return doc ?? null;
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  return store.connectors[orgId] ?? null;
}

export async function saveEncryptedDriveConnector(params: {
  orgId: string;
  googleAccountId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  grantedScopes: string[];
  refreshToken: string;
  rootFolderId: string | null;
  rootFolderName: string;
  rootFolderMode: DriveFolderMode;
}): Promise<DriveConnectorPublicMetadata> {
  const existing = await findDriveConnectorByOrg(params.orgId);
  const now = new Date().toISOString();

  let encryptedRefreshToken;
  try {
    encryptedRefreshToken = encryptSecretString(params.refreshToken);
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new DriveConnectorError("REAUTH_REQUIRED", 500, err.message);
    }
    throw err;
  }

  const record: DriveConnectorRecord = {
    orgId: params.orgId,
    googleAccountId: params.googleAccountId,
    maskedEmail: maskGoogleEmail(params.email),
    displayName: params.displayName || "Google Account",
    avatarUrl: params.avatarUrl,
    grantedScopes: params.grantedScopes,
    encryptedRefreshToken,
    rootFolderMode: existing?.rootFolderMode ?? params.rootFolderMode,
    rootFolderId: existing?.rootFolderId ?? params.rootFolderId,
    rootFolderName:
      existing?.rootFolderName ?? (params.rootFolderName || DEFAULT_ROOT_FOLDER_NAME),
    status: "connected",
    lastTestedAt: now,
    lastLatencyMs: null,
    lastError: null,
    lastChecks: null,
    pathMapping: existing?.pathMapping ?? DEFAULT_DRIVE_PATH_MAPPING,
    writePipeline: existing?.writePipeline ?? DEFAULT_DRIVE_WRITE_PIPELINE,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.connectors,
      { orgId: 1 },
      true
    );
    await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .updateOne({ orgId: record.orgId }, { $set: record }, { upsert: true });
    return toDrivePublicMetadata(record);
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  store.connectors[record.orgId] = record;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toDrivePublicMetadata(record);
}

export async function getDrivePublicMetadata(
  orgId: string
): Promise<DriveConnectorPublicMetadata | null> {
  const record = await findDriveConnectorByOrg(orgId);
  return record ? toDrivePublicMetadata(record) : null;
}

export async function getDecryptedDriveRefreshTokenInMemory(
  orgId: string
): Promise<{
  refreshToken: string;
  record: DriveConnectorRecord;
}> {
  const record = await findDriveConnectorByOrg(orgId);
  if (!record) {
    throw new DriveConnectorError(
      "REAUTH_REQUIRED",
      404,
      "No Google Drive account is connected for this organization."
    );
  }

  try {
    const refreshToken = decryptSecretString(record.encryptedRefreshToken);
    return { refreshToken, record };
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new DriveConnectorError("REAUTH_REQUIRED", 500, err.message);
    }
    throw err;
  }
}

export async function updateDriveRootFolder(
  orgId: string,
  patch: {
    rootFolderMode: DriveFolderMode;
    rootFolderId: string;
    rootFolderName: string;
  }
): Promise<DriveConnectorPublicMetadata> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const res = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        {
          $set: {
            rootFolderMode: patch.rootFolderMode,
            rootFolderId: patch.rootFolderId,
            rootFolderName: patch.rootFolderName,
            updatedAt: now,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    if (!res) {
      throw new DriveConnectorError(
        "REAUTH_REQUIRED",
        404,
        "Connect your Google Drive account before configuring folders."
      );
    }
    return toDrivePublicMetadata(res);
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) {
    throw new DriveConnectorError(
      "REAUTH_REQUIRED",
      404,
      "Connect your Google Drive account before configuring folders."
    );
  }

  const updated: DriveConnectorRecord = {
    ...existing,
    rootFolderMode: patch.rootFolderMode,
    rootFolderId: patch.rootFolderId,
    rootFolderName: patch.rootFolderName,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toDrivePublicMetadata(updated);
}

export async function updateDriveHealthResult(
  orgId: string,
  patch: {
    status: DriveConnectorStatus;
    lastLatencyMs: number | null;
    lastError: string | null;
    lastChecks?: DriveCheckItem[] | null;
  }
): Promise<DriveConnectorPublicMetadata | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<DriveConnectorRecord> = {
      status: patch.status,
      lastTestedAt: now,
      lastLatencyMs: patch.lastLatencyMs,
      lastError: patch.lastError,
      updatedAt: now,
    };
    if (patch.lastChecks !== undefined) {
      setFields.lastChecks = patch.lastChecks;
    }
    const res = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    return res ? toDrivePublicMetadata(res) : null;
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return null;

  const updated: DriveConnectorRecord = {
    ...existing,
    status: patch.status,
    lastTestedAt: now,
    lastLatencyMs: patch.lastLatencyMs,
    lastError: patch.lastError,
    lastChecks:
      patch.lastChecks !== undefined ? patch.lastChecks : existing.lastChecks,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toDrivePublicMetadata(updated);
}

export async function updateDrivePathsAndPipeline(
  orgId: string,
  patch: {
    pathMapping?: DrivePathMapping;
    writePipeline?: DriveWritePipeline;
  }
): Promise<DriveConnectorPublicMetadata> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<DriveConnectorRecord> = { updatedAt: now };
    if (patch.pathMapping) setFields.pathMapping = patch.pathMapping;
    if (patch.writePipeline) setFields.writePipeline = patch.writePipeline;

    const res = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    if (!res) {
      throw new DriveConnectorError(
        "REAUTH_REQUIRED",
        404,
        "Connect your Google Drive account before updating path settings."
      );
    }
    return toDrivePublicMetadata(res);
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) {
    throw new DriveConnectorError(
      "REAUTH_REQUIRED",
      404,
      "Connect your Google Drive account before updating path settings."
    );
  }

  const updated: DriveConnectorRecord = {
    ...existing,
    pathMapping: patch.pathMapping ?? existing.pathMapping,
    writePipeline: patch.writePipeline ?? existing.writePipeline,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toDrivePublicMetadata(updated);
}

export async function deleteDriveConnectorByOrg(orgId: string): Promise<boolean> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    const res = await db
      .collection<DriveConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .deleteOne({ orgId });
    return res.deletedCount > 0;
  }

  const store = await readLocalVaultFile<LocalDriveVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existed = Boolean(store.connectors[orgId]);
  if (existed) {
    delete store.connectors[orgId];
    await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  }
  return existed;
}

export async function recordDriveAuditEvent(params: {
  orgId: string;
  action: DriveAuditAction;
  status: "success" | "failed";
  message: string;
  latencyMs?: number | null;
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  const entry: DriveAuditLogEntry = {
    id: crypto.randomUUID(),
    orgId: params.orgId,
    action: params.action,
    status: params.status,
    message: maskStorageSecrets(params.message),
    latencyMs: params.latencyMs ?? null,
    metadata: params.metadata,
    createdAt: new Date().toISOString(),
  };

  await insertSharedAuditLog({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore,
    entry,
  });
}

export async function listDriveAuditEvents(
  orgId: string,
  page: number,
  limit: number
): Promise<DrivePaginatedLogsResult> {
  return querySharedAuditLogs<DriveAuditAction, LocalDriveVaultStore>({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore,
    orgId,
    page,
    limit,
  });
}
