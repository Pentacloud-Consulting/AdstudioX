import {
  CONTROL_PLANE_COLLECTIONS,
  LOCAL_VAULT_FILE_PATH,
} from "../config/constants";
import type {
  AuditLogEntry,
  CollectionMapping,
  ConnectorRecord,
  ConnectorStatus,
  WriteSettings,
} from "../types/mongodb.types";
import {
  ensureCollectionIndex,
  getSharedControlPlaneDb,
  readLocalVaultFile,
  writeLocalVaultFile,
} from "../../shared/controlPlane.store";

interface LocalMongoVaultStore {
  connectors: Record<string, ConnectorRecord>;
  auditLogs: AuditLogEntry[];
}

const createEmptyStore = (): LocalMongoVaultStore => ({
  connectors: {},
  auditLogs: [],
});

export async function findConnectorByOrg(
  orgId: string
): Promise<ConnectorRecord | null> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(db, CONTROL_PLANE_COLLECTIONS.connectors, { orgId: 1 }, true);
    const doc = await db
      .collection<ConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOne({ orgId }, { projection: { _id: 0 } });
    if (doc) return doc;
  }

  const store = await readLocalVaultFile<LocalMongoVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  return store.connectors[orgId] ?? null;
}

export async function upsertConnector(
  record: ConnectorRecord
): Promise<ConnectorRecord> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(db, CONTROL_PLANE_COLLECTIONS.connectors, { orgId: 1 }, true);
    await db
      .collection<ConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .updateOne({ orgId: record.orgId }, { $set: record }, { upsert: true });
  }

  // Always mirror encrypted-only vault state locally so BYOS DB bridge resolves synchronously
  const store = await readLocalVaultFile<LocalMongoVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  store.connectors[record.orgId] = record;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return record;
}

export async function updateConnectorHealth(
  orgId: string,
  patch: {
    status: ConnectorStatus;
    lastTestedAt: string;
    lastLatencyMs: number | null;
    lastError: string | null;
  }
): Promise<ConnectorRecord | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  let dbResult: ConnectorRecord | null = null;
  if (db) {
    const res = await db
      .collection<ConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        {
          $set: {
            status: patch.status,
            lastTestedAt: patch.lastTestedAt,
            lastLatencyMs: patch.lastLatencyMs,
            lastError: patch.lastError,
            updatedAt: now,
          },
        },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    dbResult = res ?? null;
  }

  const store = await readLocalVaultFile<LocalMongoVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return dbResult;

  const updated: ConnectorRecord = {
    ...existing,
    status: patch.status,
    lastTestedAt: patch.lastTestedAt,
    lastLatencyMs: patch.lastLatencyMs,
    lastError: patch.lastError,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return dbResult ?? updated;
}

export async function updateConnectorSettings(
  orgId: string,
  patch: {
    collectionMapping?: CollectionMapping;
    writeSettings?: WriteSettings;
  }
): Promise<ConnectorRecord | null> {
  const now = new Date().toISOString();
  const db = await getSharedControlPlaneDb();
  let dbResult: ConnectorRecord | null = null;
  if (db) {
    const setFields: Partial<ConnectorRecord> = { updatedAt: now };
    if (patch.collectionMapping) setFields.collectionMapping = patch.collectionMapping;
    if (patch.writeSettings) setFields.writeSettings = patch.writeSettings;

    const res = await db
      .collection<ConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .findOneAndUpdate(
        { orgId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
    dbResult = res ?? null;
  }

  const store = await readLocalVaultFile<LocalMongoVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existing = store.connectors[orgId];
  if (!existing) return dbResult;

  const updated: ConnectorRecord = {
    ...existing,
    collectionMapping: patch.collectionMapping ?? existing.collectionMapping,
    writeSettings: patch.writeSettings ?? existing.writeSettings,
    updatedAt: now,
  };
  store.connectors[orgId] = updated;
  await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  return dbResult ?? updated;
}

export async function deleteConnectorByOrg(orgId: string): Promise<boolean> {
  const db = await getSharedControlPlaneDb();
  let dbDeleted = false;
  if (db) {
    const result = await db
      .collection<ConnectorRecord>(CONTROL_PLANE_COLLECTIONS.connectors)
      .deleteOne({ orgId });
    dbDeleted = result.deletedCount > 0;
  }

  const store = await readLocalVaultFile<LocalMongoVaultStore>(
    LOCAL_VAULT_FILE_PATH,
    createEmptyStore
  );
  const existed = Boolean(store.connectors[orgId]);
  if (existed) {
    delete store.connectors[orgId];
    await writeLocalVaultFile(LOCAL_VAULT_FILE_PATH, store);
  }
  return dbDeleted || existed;
}
