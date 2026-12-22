import crypto from "crypto";
import {
  CONTROL_PLANE_COLLECTIONS,
  LOCAL_VAULT_FILE_PATH,
} from "../config/constants";
import type {
  AwsAuditLogEntry,
  AwsConnectorRecord,
  AwsPathMapping,
  AwsWritePipeline,
  ConnectorStatus,
  PermissionCheckResult,
} from "../types/aws.types";
import {
  ensureCollectionIndex,
  getSharedControlPlaneDb,
  readLocalVaultFile,
  writeLocalVaultFile,
} from "../../shared/controlPlane.store";

interface ExternalIdRecord {
  orgId: string;
  externalId: string;
  createdAt: string;
}

interface LocalAwsVaultStore {
  connectors: Record<string, AwsConnectorRecord>;
  externalIds: Record<string, string>;
  auditLogs: AwsAuditLogEntry[];
}

const createEmptyStore = (): LocalAwsVaultStore => ({
  connectors: {},
  externalIds: {},
  auditLogs: [],
});

/**
 * Generates (or returns) the immutable server-side External ID scoped to an org.
 */
export async function getOrCreateOrgExternalId(orgId: string): Promise<string> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.externalIds,
      { orgId: 1 },
      true
    );
    const col = db.collection<ExternalIdRecord>(
      CONTROL_PLANE_COLLECTIONS.externalIds
    );
    const existing = await col.findOne({ orgId }, { projection: { _id: 0 } });
    if (existing?.externalId) {
      return existing.externalId;
    }

    const generated = `adstudiox-${crypto.randomBytes(12).toString("hex")}`;
    await col.updateOne(
      { orgId },
      {
        $setOnInsert: {
          orgId,
          externalId: generated,
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
    const confirmed = await col.findOne({ orgId }, { projection: { _id: 0 } });
    return confirmed?.externalId ?? generated;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  if (store.externalIds[orgId]) {
    return store.externalIds[orgId];
  }

  const generated = `adstudiox-${crypto.randomBytes(12).toString("hex")}`;
  store.externalIds[orgId] = generated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return generated;
}

export async function findAwsConnectorByOrg(
  orgId: string
): Promise<AwsConnectorRecord | null> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.connectors,
      { orgId: 1 },
      true
    );
    const doc = await db
      .collection<AwsConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOne({ orgId }, { projection: { _id: 0 } });
    return doc ?? null;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  return store.connectors[orgId] ?? null;
}

export async function upsertAwsConnector(
  record: AwsConnectorRecord
): Promise<AwsConnectorRecord> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(
      db,
      CONTROL_PLANE_COLLECTIONS.connectors,
      { orgId: 1 },
      true
    );
    await db
      .collection<AwsConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .updateOne({ orgId: record.orgId }, { $set: record }, { upsert: true });
    return record;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  store.connectors[record.orgId] = record;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return record;
}

export async function updateAwsConnectorHealth(
  orgId: string,
  patch: {
    status: ConnectorStatus;
    lastTestedAt: string;
    lastLatencyMs: number | null;
    lastError: string | null;
    lastPermissions?: PermissionCheckResult | null;
  }
): Promise<AwsConnectorRecord | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<AwsConnectorRecord> = {
      status: patch.status,
      lastTestedAt: patch.lastTestedAt,
      lastLatencyMs: patch.lastLatencyMs,
      lastError: patch.lastError,
      updatedAt: now,
    };
    if (patch.lastPermissions !== undefined) {
      setFields.lastPermissions = patch.lastPermissions;
    }
    const res = await db
      .collection<AwsConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    return res ?? null;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return null;

  const updated: AwsConnectorRecord = {
    ...existing,
    status: patch.status,
    lastTestedAt: patch.lastTestedAt,
    lastLatencyMs: patch.lastLatencyMs,
    lastError: patch.lastError,
    lastPermissions:
      patch.lastPermissions !== undefined
        ? patch.lastPermissions
        : existing.lastPermissions,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return updated;
}

export async function updateAwsConnectorSettings(
  orgId: string,
  patch: {
    pathMapping?: AwsPathMapping;
    writePipeline?: AwsWritePipeline;
  }
): Promise<AwsConnectorRecord | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  if (db) {
    const setFields: Partial<AwsConnectorRecord> = { updatedAt: now };
    if (patch.pathMapping) setFields.pathMapping = patch.pathMapping;
    if (patch.writePipeline) setFields.writePipeline = patch.writePipeline;

    const res = await db
      .collection<AwsConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    return res ?? null;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return null;

  const updated: AwsConnectorRecord = {
    ...existing,
    pathMapping: patch.pathMapping ?? existing.pathMapping,
    writePipeline: patch.writePipeline ?? existing.writePipeline,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return updated;
}

export async function deleteAwsConnectorByOrg(orgId: string): Promise<boolean> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    const result = await db
      .collection<AwsConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .deleteOne({ orgId });
    return result.deletedCount > 0;
  }

  const store = await readLocalVaultFile<LocalAwsVaultStore>(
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
