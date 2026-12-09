import { MongoClient } from "mongodb";
import { getDecryptedSessionCredentials } from "../session-vault";
import type {
  BatchWriteItem,
  HealthResult,
  PayloadKind,
  StorageAdapter,
  StoragePayload,
  TestResult,
  WriteMeta,
  WriteResult,
} from "../storage.types";
import { StorageError } from "../storage.types";

const COLLECTION_BY_KIND: Record<PayloadKind, string> = {
  draft: "post_drafts",
  sentiment: "sentiment_scores",
  report: "reports",
};

let sharedTestClient: MongoClient | null = null;
let sharedTestUri: string | null = null;

async function getTestMongoClient(uri: string): Promise<MongoClient> {
  if (sharedTestClient && sharedTestUri === uri) {
    return sharedTestClient;
  }
  if (sharedTestClient) {
    await sharedTestClient.close().catch(() => {});
  }
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000,
  });
  await client.connect();
  sharedTestClient = client;
  sharedTestUri = uri;
  return client;
}

export class TestMongoStorageAdapter implements StorageAdapter {
  public readonly provider = "test-mongo" as const;

  constructor(private readonly workspaceId: string) {}

  private async getDb() {
    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "test-mongo"
    );
    if (cred.provider !== "test-mongo") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "test-mongo",
        message: "Invalid Test MongoDB credential payload.",
      });
    }
    const client = await getTestMongoClient(cred.uri);
    return {
      db: client.db(cred.dbName),
      dbName: cred.dbName,
    };
  }

  public async testConnection(): Promise<TestResult> {
    const startedAt = Date.now();
    const { db, dbName } = await this.getDb();
    await db.command({ ping: 1 });
    return {
      ok: true,
      provider: "test-mongo",
      latencyMs: Date.now() - startedAt,
      message: `Connected to fallback Test MongoDB (${dbName}).`,
    };
  }

  public async write(
    kind: PayloadKind,
    payload: StoragePayload,
    meta: WriteMeta
  ): Promise<WriteResult> {
    const results = await this.writeBatch(kind, [{ payload, meta }]);
    return results[0];
  }

  public async writeBatch(
    kind: PayloadKind,
    items: BatchWriteItem[]
  ): Promise<WriteResult[]> {
    if (items.length === 0) return [];
    const startedAt = Date.now();
    const { db } = await this.getDb();
    const collectionName = COLLECTION_BY_KIND[kind];
    const collection = db.collection(collectionName);

    const docs = items.map((entry) => ({
      ...entry.payload,
      id: entry.meta.id,
      workspaceId: entry.meta.workspaceId,
      kind,
      writtenAt: entry.meta.timestamp ?? new Date().toISOString(),
    }));

    try {
      await collection.insertMany(docs, { ordered: false });
      const latencyMs = Date.now() - startedAt;
      return items.map((entry) => ({
        ok: true,
        provider: "test-mongo",
        kind,
        id: entry.meta.id,
        destination: collectionName,
        attempts: 1,
        latencyMs,
      }));
    } catch (err) {
      throw new StorageError({
        code: "WRITE_FAILED",
        provider: "test-mongo",
        message:
          err instanceof Error
            ? err.message
            : "Test MongoDB fallback write failed.",
        retryable: true,
      });
    }
  }

  public async health(): Promise<HealthResult> {
    try {
      const res = await this.testConnection();
      return {
        ok: res.ok,
        provider: "test-mongo",
        status: res.ok ? "healthy" : "error",
        latencyMs: res.latencyMs,
        checkedAt: new Date().toISOString(),
        message: res.message,
      };
    } catch (err) {
      return {
        ok: false,
        provider: "test-mongo",
        status: "error",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message:
          err instanceof Error
            ? err.message
            : "Test MongoDB health check failed.",
      };
    }
  }

  public async close(): Promise<void> {
    if (sharedTestClient) {
      await sharedTestClient.close().catch(() => {});
      sharedTestClient = null;
      sharedTestUri = null;
    }
  }
}
