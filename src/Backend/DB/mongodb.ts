import fs from "fs";
import { Db, MongoClient } from "mongodb";
import { getMongoConfig } from "@/Backend/Config/env";
import { LOCAL_VAULT_FILE_PATH } from "@/Backend/Storage/MongoDB/config/constants";
import { decryptConnectionUri } from "@/Backend/Storage/MongoDB/services/encryption.service";
import type { ConnectorRecord } from "@/Backend/Storage/MongoDB/types/mongodb.types";

export class DatabaseConfigurationError extends Error {
  readonly statusCode = 503;
  constructor(
    message = "MONGODB_URI is not configured and no BYOS MongoDB connector is active."
  ) {
    super(message);
    this.name = "DatabaseConfigurationError";
  }
}

interface GlobalMongoCache {
  clientsByUri?: Map<string, Promise<MongoClient>>;
  indexesReadyForDb?: string;
}

const globalForMongo = globalThis as unknown as {
  __adstudioxMongo?: GlobalMongoCache;
};

function getCache(): GlobalMongoCache {
  if (!globalForMongo.__adstudioxMongo) {
    globalForMongo.__adstudioxMongo = {};
  }
  return globalForMongo.__adstudioxMongo;
}

function resolveEffectiveMongoConfig(): { uri: string | null; dbName: string } {
  const envConfig = getMongoConfig();

  // Priority 1: Active BYOS Storage Vault MongoDB connector (zero-retention: client data goes to client's DB)
  try {
    if (fs.existsSync(LOCAL_VAULT_FILE_PATH)) {
      const raw = fs.readFileSync(LOCAL_VAULT_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw) as {
        connectors?: Record<string, ConnectorRecord>;
      };
      const records = Object.values(parsed.connectors ?? {}).filter(
        (rec) => rec && rec.status !== "disconnected" && rec.encryptedUri
      );
      if (records.length > 0) {
        records.sort(
          (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)
        );
        const active = records[0];
        const uri = decryptConnectionUri(active.encryptedUri);
        return {
          uri,
          dbName: active.dbName || envConfig.dbName,
        };
      }
    }
  } catch {
    // Fall back to envConfig if vault read/decrypt fails
  }

  // Priority 2: Fallback to server MONGODB_URI when no BYOS MongoDB connector is active
  return envConfig;
}

export function isMongoConfigured(): boolean {
  return Boolean(resolveEffectiveMongoConfig().uri);
}

export async function getMongoClient(): Promise<MongoClient> {
  const { uri } = resolveEffectiveMongoConfig();
  if (!uri) {
    throw new DatabaseConfigurationError();
  }

  return getClientForUri(uri);
}

/** True when AdStudioX's own database (MONGODB_URI) is set. */
export function isPlatformMongoConfigured(): boolean {
  return Boolean(getMongoConfig().uri);
}

/**
 * AdStudioX's own database (MONGODB_URI / MONGODB_DB_NAME). Unlike getDb(), this
 * never switches to a customer's BYOS MongoDB connector. Use it for platform
 * data that must stay with us: connections, OAuth keys, audit logs, counters.
 * Customer content goes to their storage through the Storage router instead.
 */
export async function getPlatformDb(): Promise<Db> {
  const { uri, dbName } = getMongoConfig();
  if (!uri) {
    throw new DatabaseConfigurationError("MONGODB_URI is not configured.");
  }
  const client = await getClientForUri(uri);
  return client.db(dbName);
}

async function getClientForUri(uri: string): Promise<MongoClient> {
  const cache = getCache();
  if (!cache.clientsByUri) {
    cache.clientsByUri = new Map<string, Promise<MongoClient>>();
  }

  const existingPromise = cache.clientsByUri.get(uri);
  if (existingPromise) {
    try {
      return await existingPromise;
    } catch {
      cache.clientsByUri.delete(uri);
    }
  }

  const client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  });

  client.on("close", () => {
    cache.clientsByUri?.delete(uri);
    cache.indexesReadyForDb = undefined;
  });

  const connectPromise = client.connect().catch((err) => {
    cache.clientsByUri?.delete(uri);
    throw err;
  });

  cache.clientsByUri.set(uri, connectPromise);
  return connectPromise;
}

async function ensureIndexes(db: Db): Promise<void> {
  const cache = getCache();
  if (cache.indexesReadyForDb === db.databaseName) {
    return;
  }

  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("workspaces").createIndex({ slug: 1 }, { unique: true }),
    db
      .collection("workspace_members")
      .createIndex({ workspaceId: 1, userId: 1 }, { unique: true }),
    db.collection("workspace_members").createIndex({ userId: 1 }),
    db
      .collection("meta_app_configs")
      .createIndex({ workspaceId: 1 }, { unique: true }),
    db
      .collection("meta_connections")
      .createIndex({ workspaceId: 1 }, { unique: true }),
    db
      .collection("oauth_states")
      .createIndex({ stateHash: 1 }, { unique: true }),
    db
      .collection("oauth_states")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("oauth_pending_selections")
      .createIndex({ selectionTokenHash: 1 }, { unique: true }),
    db
      .collection("oauth_pending_selections")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("social_connections").createIndex(
      { workspaceId: 1, platform: 1, externalAccountId: 1 },
      { unique: true }
    ),
    db
      .collection("social_connections")
      .createIndex({ workspaceId: 1, status: 1 }),
    db
      .collection("media_assets")
      .createIndex({ workspaceId: 1, createdAt: -1 }),
    db
      .collection("post_drafts")
      .createIndex({ workspaceId: 1, updatedAt: -1 }),
    db.collection("publish_batches").createIndex(
      { workspaceId: 1, idempotencyKey: 1 },
      { unique: true }
    ),
    db
      .collection("publish_batches")
      .createIndex({ workspaceId: 1, createdAt: -1 }),
    db
      .collection("publish_records")
      .createIndex({ workspaceId: 1, batchId: 1 }),
    db
      .collection("publish_records")
      .createIndex({ workspaceId: 1, createdAt: -1 }),
    db
      .collection("scheduled_posts")
      .createIndex({ workspaceId: 1, scheduledForUtc: 1 }),
    db
      .collection("scheduled_posts")
      .createIndex({ status: 1, scheduledForUtc: 1 }),
    db.collection("inbox_threads").createIndex(
      { workspaceId: 1, connectionId: 1, channelType: 1, externalThreadId: 1 },
      { unique: true }
    ),
    db.collection("inbox_threads").createIndex({
      workspaceId: 1,
      platform: 1,
      channelType: 1,
      isRead: 1,
      lastMessageAt: -1,
    }),
    db.collection("inbox_messages").createIndex(
      { workspaceId: 1, connectionId: 1, externalMessageId: 1 },
      { unique: true }
    ),
    db
      .collection("inbox_messages")
      .createIndex({ workspaceId: 1, threadId: 1, sentAt: 1 }),
  ]);

  cache.indexesReadyForDb = db.databaseName;
}

export async function getDb(): Promise<Db> {
  const { dbName } = resolveEffectiveMongoConfig();
  const client = await getMongoClient();
  const db = client.db(dbName);
  await ensureIndexes(db);
  return db;
}

