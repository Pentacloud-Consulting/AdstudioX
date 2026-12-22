import crypto from "crypto";
import {
  CONTROL_PLANE_COLLECTIONS,
  DEFAULT_PATH_MAPPING,
  DEFAULT_WRITE_PIPELINE,
  LOCAL_VAULT_FILE_PATH,
  getPlatformServiceAccountEmail,
} from "../config/constants";
import type {
  GcpAuditAction,
  GcpAuditLogEntry,
  GcpAuthMethod,
  GcpConnectorPublicMetadata,
  GcpConnectorRecord,
  GcpPaginatedLogsResult,
  GcpPathMapping,
  GcpSecretCredentials,
  GcpVerificationCheck,
  GcpWritePipeline,
  ConnectorStatus,
} from "../types/gcp.types";
import {
  maskGcpIdentifier,
  maskServiceAccountEmail,
} from "../utils/bucket.util";
import { GcpConnectorError } from "../utils/errors";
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
  decryptJsonSecret,
  encryptJsonSecret,
} from "../../shared/encryption.service";
import { maskStorageSecrets } from "../../shared/errors";
import { normalizeObjectPrefix } from "../../shared/writer.util";

interface VerificationTokenRecord {
  orgId: string;
  token: string;
  createdAt: string;
}

interface LocalGcpVaultStore {
  connectors: Record<string, GcpConnectorRecord>;
  verificationTokens: Record<string, string>;
  auditLogs: GcpAuditLogEntry[];
}

const createEmptyStore = (): LocalGcpVaultStore => ({
  connectors: {},
  verificationTokens: {},
  auditLogs: [],
});

export function toGcpPublicMetadata(
  record: GcpConnectorRecord
): GcpConnectorPublicMetadata {
  return {
    orgId: record.orgId,
    storageType: record.storageType ?? "gcs",
    firestoreDatabaseId: record.firestoreDatabaseId,
    maskedBucket: record.maskedBucket,
    maskedProject: record.maskedProject,
    maskedKeyHint: record.maskedKeyHint,
    location: record.location,
    authMethod: record.authMethod,
    verificationToken: record.verificationToken,
    platformServiceAccountEmail: getPlatformServiceAccountEmail(),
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

/**
 * Generates or fetches the stable server-side bucket verification token per org.
 */
export async function getOrCreateGcpVerificationToken(
  orgId: string
): Promise<string> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.verificationTokens,
      { orgId: 1 },
      true
    );
    const col = db.collection<VerificationTokenRecord>(
      CONTROL_PLANE_COLLECTIONS.verificationTokens
    );
    const existing = await col.findOne({ orgId }, { projection: { _id: 0 } });
    if (existing?.token) return existing.token;

    const generated = `verify-${crypto.randomBytes(10).toString("hex")}`;
    await col.updateOne(
      { orgId },
      {
        $setOnInsert: {
          orgId,
          token: generated,
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
    const confirmed = await col.findOne({ orgId }, { projection: { _id: 0 } });
    return confirmed?.token ?? generated;
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  if (store.verificationTokens[orgId]) {
    return store.verificationTokens[orgId];
  }

  const generated = `verify-${crypto.randomBytes(10).toString("hex")}`;
  store.verificationTokens[orgId] = generated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return generated;
}

export async function findGcpConnectorByOrg(
  orgId: string
): Promise<GcpConnectorRecord | null> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.connectors,
      { orgId: 1 },
      true
    );
    const doc = await db
      .collection<GcpConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOne({ orgId }, { projection: { _id: 0 } });
    return doc ?? null;
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  return store.connectors[orgId] ?? null;
}

export async function saveEncryptedGcpConnector(params: {
  orgId: string;
  storageType?: "gcs" | "firestore";
  firestoreDatabaseId?: string;
  location: string;
  basePrefix: string;
  authMethod: GcpAuthMethod;
  credentials: GcpSecretCredentials;
  latencyMs: number;
  checks: GcpVerificationCheck[];
}): Promise<GcpConnectorPublicMetadata> {
  const existing = await findGcpConnectorByOrg(params.orgId);
  const verificationToken = await getOrCreateGcpVerificationToken(params.orgId);
  const now = new Date().toISOString();

  let encryptedCredentials;
  try {
    encryptedCredentials = encryptJsonSecret<GcpSecretCredentials>(
      params.credentials
    );
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new GcpConnectorError("INVALID_KEY", 500, err.message);
    }
    throw err;
  }

  const existingMapping = existing?.pathMapping ?? DEFAULT_PATH_MAPPING;
  const pathMapping: GcpPathMapping = {
    ...existingMapping,
    basePrefix: normalizeObjectPrefix(params.basePrefix || existingMapping.basePrefix),
  };

  const record: GcpConnectorRecord = {
    orgId: params.orgId,
    storageType: params.storageType ?? "gcs",
    firestoreDatabaseId: params.firestoreDatabaseId,
    maskedBucket:
      params.storageType === "firestore"
        ? params.firestoreDatabaseId?.trim() || "(default)"
        : maskGcpIdentifier(params.credentials.bucketName),
    maskedProject: maskGcpIdentifier(params.credentials.projectId),
    maskedKeyHint:
      params.credentials.authMethod === "service_account_key"
        ? maskServiceAccountEmail(params.credentials.clientEmail)
        : null,
    location: params.location,
    authMethod: params.authMethod,
    verificationToken,
    encryptedCredentials,
    status: "connected",
    lastTestedAt: now,
    lastLatencyMs: params.latencyMs,
    lastError: null,
    lastChecks: params.checks,
    pathMapping,
    writePipeline: existing?.writePipeline ?? DEFAULT_WRITE_PIPELINE,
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
      .collection<GcpConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .updateOne({ orgId: record.orgId }, { $set: record }, { upsert: true });
    return toGcpPublicMetadata(record);
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  store.connectors[record.orgId] = record;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toGcpPublicMetadata(record);
}

export async function getGcpPublicMetadata(
  orgId: string
): Promise<GcpConnectorPublicMetadata | null> {
  const record = await findGcpConnectorByOrg(orgId);
  return record ? toGcpPublicMetadata(record) : null;
}

export async function getDecryptedGcpCredentialsInMemory(orgId: string): Promise<{
  credentials: GcpSecretCredentials;
  location: string;
  verificationToken: string;
  pathMapping: GcpPathMapping;
  writePipeline: GcpWritePipeline;
  maskedBucket: string;
}> {
  const record = await findGcpConnectorByOrg(orgId);
  if (!record) {
    throw new GcpConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "No Google Cloud Storage connector is configured for this organization."
    );
  }

  let credentials: GcpSecretCredentials;
  try {
    credentials = decryptJsonSecret<GcpSecretCredentials>(
      record.encryptedCredentials
    );
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new GcpConnectorError("INVALID_KEY", 500, err.message);
    }
    throw err;
  }

  return {
    credentials,
    location: record.location,
    verificationToken: record.verificationToken,
    pathMapping: record.pathMapping,
    writePipeline: record.writePipeline,
    maskedBucket: record.maskedBucket,
  };
}

export async function recordGcpHealthResult(
  orgId: string,
  patch: {
    status: ConnectorStatus;
    lastLatencyMs: number | null;
    lastError: string | null;
    lastChecks?: GcpVerificationCheck[] | null;
  }
): Promise<GcpConnectorPublicMetadata | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<GcpConnectorRecord> = {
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
      .collection<GcpConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    return res ? toGcpPublicMetadata(res) : null;
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return null;

  const updated: GcpConnectorRecord = {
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
  return toGcpPublicMetadata(updated);
}

export async function updateGcpPathsAndPipeline(
  orgId: string,
  patch: {
    pathMapping?: GcpPathMapping;
    writePipeline?: GcpWritePipeline;
  }
): Promise<GcpConnectorPublicMetadata> {
  const normalizedMapping = patch.pathMapping
    ? {
        basePrefix: normalizeObjectPrefix(patch.pathMapping.basePrefix),
        draftsPrefix: normalizeObjectPrefix(patch.pathMapping.draftsPrefix),
        sentimentPrefix: normalizeObjectPrefix(patch.pathMapping.sentimentPrefix),
        reportsPrefix: normalizeObjectPrefix(patch.pathMapping.reportsPrefix),
      }
    : undefined;

  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<GcpConnectorRecord> = { updatedAt: now };
    if (normalizedMapping) setFields.pathMapping = normalizedMapping;
    if (patch.writePipeline) setFields.writePipeline = patch.writePipeline;

    const res = await db
      .collection<GcpConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    if (!res) {
      throw new GcpConnectorError(
        "BUCKET_NOT_FOUND",
        404,
        "Connect a GCS bucket before updating path mappings or write settings."
      );
    }
    return toGcpPublicMetadata(res);
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) {
    throw new GcpConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "Connect a GCS bucket before updating path mappings or write settings."
    );
  }

  const updated: GcpConnectorRecord = {
    ...existing,
    pathMapping: normalizedMapping ?? existing.pathMapping,
    writePipeline: patch.writePipeline ?? existing.writePipeline,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return toGcpPublicMetadata(updated);
}

export async function deleteGcpConnectorCredentials(orgId: string): Promise<boolean> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    const result = await db
      .collection<GcpConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .deleteOne({ orgId });
    return result.deletedCount > 0;
  }

  const store = await readLocalVaultFile<LocalGcpVaultStore>(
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

export async function recordGcpAuditEvent(params: {
  orgId: string;
  action: GcpAuditAction;
  status: "success" | "failed";
  message: string;
  latencyMs?: number | null;
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  const entry: GcpAuditLogEntry = {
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

export async function listGcpAuditEvents(
  orgId: string,
  page: number,
  limit: number
): Promise<GcpPaginatedLogsResult> {
  return querySharedAuditLogs<GcpAuditAction, LocalGcpVaultStore>({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore,
    orgId,
    page,
    limit,
  });
}
