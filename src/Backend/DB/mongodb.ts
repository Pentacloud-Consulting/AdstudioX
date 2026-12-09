import { Db, MongoClient } from "mongodb";
import { getMongoConfig } from "@/Backend/Config/env";

export class DatabaseConfigurationError extends Error {
  readonly statusCode = 503;
  constructor(
    message = "MONGODB_URI is not configured. Set MONGODB_URI in your environment variables."
  ) {
    super(message);
    this.name = "DatabaseConfigurationError";
  }
}

interface GlobalMongoCache {
  client?: MongoClient;
  clientPromise?: Promise<MongoClient>;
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

export function isMongoConfigured(): boolean {
  return Boolean(getMongoConfig().uri);
}

export async function getMongoClient(): Promise<MongoClient> {
  const { uri } = getMongoConfig();
  if (!uri) {
    throw new DatabaseConfigurationError();
  }

  const cache = getCache();
  if (cache.client) {
    return cache.client;
  }

  if (!cache.clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    cache.clientPromise = client.connect().then((connected) => {
      cache.client = connected;
      return connected;
    });
  }

  try {
    return await cache.clientPromise;
  } catch (err) {
    cache.clientPromise = undefined;
    throw err;
  }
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
  const { dbName } = getMongoConfig();
  const client = await getMongoClient();
  const db = client.db(dbName);
  await ensureIndexes(db);
  return db;
}

