import fs from "fs/promises";
import path from "path";
import { MongoClient, type Db, type Document } from "mongodb";
import type { SharedAuditLogRecord, SharedPaginatedLogs } from "./types";

const DEFAULT_CONTROL_PLANE_DB =
  process.env.CONTROL_PLANE_DB_NAME || "adstudiox_control_plane";

declare global {
  var __adstudioxSharedControlClient: MongoClient | undefined;
  var __adstudioxSharedIndexesReady: Set<string> | undefined;
  var __adstudioxSharedLocalFiles: Map<string, unknown> | undefined;
}

export async function getSharedControlPlaneDb(): Promise<Db | null> {
  const controlUri = process.env.MONGODB_URI?.trim();
  if (!controlUri) return null;

  if (!globalThis.__adstudioxSharedControlClient) {
    const client = new MongoClient(controlUri, {
      serverSelectionTimeoutMS: 6000,
      connectTimeoutMS: 6000,
    });
    await client.connect();
    globalThis.__adstudioxSharedControlClient = client;
  }

  return globalThis.__adstudioxSharedControlClient.db(DEFAULT_CONTROL_PLANE_DB);
}

export async function ensureCollectionIndex(
  db: Db,
  collectionName: string,
  keys: Record<string, 1 | -1>,
  unique: boolean = false
): Promise<void> {
  if (!globalThis.__adstudioxSharedIndexesReady) {
    globalThis.__adstudioxSharedIndexesReady = new Set<string>();
  }
  const cacheKey = `${collectionName}:${JSON.stringify(keys)}:${unique}`;
  if (globalThis.__adstudioxSharedIndexesReady.has(cacheKey)) return;

  await db.collection(collectionName).createIndex(keys, { unique });
  globalThis.__adstudioxSharedIndexesReady.add(cacheKey);
}

export async function readLocalVaultFile<T>(
  filePath: string,
  createEmpty: () => T
): Promise<T> {
  if (!globalThis.__adstudioxSharedLocalFiles) {
    globalThis.__adstudioxSharedLocalFiles = new Map<string, unknown>();
  }
  const cached = globalThis.__adstudioxSharedLocalFiles.get(filePath);
  if (cached !== undefined) {
    return cached as T;
  }

  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as T;
    globalThis.__adstudioxSharedLocalFiles.set(filePath, parsed);
    return parsed;
  } catch {
    const empty = createEmpty();
    globalThis.__adstudioxSharedLocalFiles.set(filePath, empty);
    return empty;
  }
}

export async function writeLocalVaultFile<T>(
  filePath: string,
  data: T
): Promise<void> {
  if (!globalThis.__adstudioxSharedLocalFiles) {
    globalThis.__adstudioxSharedLocalFiles = new Map<string, unknown>();
  }
  globalThis.__adstudioxSharedLocalFiles.set(filePath, data);

  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Continue via in-memory cache if filesystem is read-only
  }
}

export async function insertSharedAuditLog<
  TAction extends string,
  TStore extends { auditLogs: SharedAuditLogRecord<TAction>[] }
>(params: {
  collectionName: string;
  localFilePath: string;
  createEmptyStore: () => TStore;
  entry: SharedAuditLogRecord<TAction>;
}): Promise<void> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(db, params.collectionName, {
      orgId: 1,
      createdAt: -1,
    });
    await db
      .collection<SharedAuditLogRecord<TAction> & Document>(params.collectionName)
      .insertOne(params.entry as SharedAuditLogRecord<TAction> & Document);
    return;
  }

  const store = await readLocalVaultFile<TStore>(
    params.localFilePath,
    params.createEmptyStore
  );
  store.auditLogs.unshift(params.entry);
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
  await writeLocalVaultFile(params.localFilePath, store);
}

export async function querySharedAuditLogs<
  TAction extends string,
  TStore extends { auditLogs: SharedAuditLogRecord<TAction>[] }
>(params: {
  collectionName: string;
  localFilePath: string;
  createEmptyStore: () => TStore;
  orgId: string;
  page: number;
  limit: number;
}): Promise<SharedPaginatedLogs<TAction>> {
  const db = await getSharedControlPlaneDb();
  if (db) {
    await ensureCollectionIndex(db, params.collectionName, {
      orgId: 1,
      createdAt: -1,
    });
    const col = db.collection<SharedAuditLogRecord<TAction>>(
      params.collectionName
    );
    const total = await col.countDocuments({ orgId: params.orgId });
    const logs = await col
      .find({ orgId: params.orgId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .skip((params.page - 1) * params.limit)
      .limit(params.limit)
      .toArray();
    return {
      logs,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    };
  }

  const store = await readLocalVaultFile<TStore>(
    params.localFilePath,
    params.createEmptyStore
  );
  const matching = store.auditLogs.filter(
    (item) => item.orgId === params.orgId
  );
  const total = matching.length;
  const start = (params.page - 1) * params.limit;

  return {
    logs: matching.slice(start, start + params.limit),
    page: params.page,
    limit: params.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}
