import crypto from "crypto";
import { sleepMs } from "../shared/writer.util";
import { adapterRegistry } from "./adapter.registry";
import { DriveStorageAdapter } from "./adapters/drive.adapter";
import { DynamoDbStorageAdapter } from "./adapters/dynamodb.adapter";
import { FirestoreStorageAdapter } from "./adapters/firestore.adapter";
import { GcsStorageAdapter } from "./adapters/gcs.adapter";
import { MongoDbStorageAdapter } from "./adapters/mongodb.adapter";
import { S3StorageAdapter } from "./adapters/s3.adapter";
import { TestMongoStorageAdapter } from "./adapters/testmongo.adapter";
import {
  evictSessionVault,
  resolveActiveWorkspaceConnector,
} from "./session-vault";
import type {
  BatchWriteItem,
  HealthResult,
  PayloadKind,
  RouterAuditSummary,
  StorageAdapter,
  StoragePayload,
  StorageProvider,
  TestResult,
  WriteMeta,
  WriteResult,
} from "./storage.types";
import { StorageError, redactPayloadAndSecrets } from "./storage.types";

// Register all built-in adapters into the pluggable registry
adapterRegistry.register(
  "mongodb",
  (ctx) => new MongoDbStorageAdapter(ctx.workspaceId)
);
adapterRegistry.register("s3", (ctx) => new S3StorageAdapter(ctx.workspaceId));
adapterRegistry.register(
  "dynamodb",
  (ctx) => new DynamoDbStorageAdapter(ctx.workspaceId)
);
adapterRegistry.register("gcs", (ctx) => new GcsStorageAdapter(ctx.workspaceId));
adapterRegistry.register(
  "firestore",
  (ctx) => new FirestoreStorageAdapter(ctx.workspaceId)
);
adapterRegistry.register(
  "drive",
  (ctx) => new DriveStorageAdapter(ctx.workspaceId)
);
adapterRegistry.register(
  "test-mongo",
  (ctx) => new TestMongoStorageAdapter(ctx.workspaceId)
);

const MAX_AUDIT_SUMMARIES = 200;
const routerAuditBuffer: RouterAuditSummary[] = [];

function recordZeroRetentionAudit(summary: RouterAuditSummary): void {
  routerAuditBuffer.unshift(summary);
  if (routerAuditBuffer.length > MAX_AUDIT_SUMMARIES) {
    routerAuditBuffer.length = MAX_AUDIT_SUMMARIES;
  }
}

export function getRecentRouterAuditSummaries(
  workspaceId?: string
): RouterAuditSummary[] {
  if (!workspaceId) return [...routerAuditBuffer];
  return routerAuditBuffer.filter((item) => item.workspaceId === workspaceId);
}

function shouldFallbackToTestMongo(): boolean {
  const mode = process.env.STORAGE_FALLBACK_MODE?.trim().toLowerCase();
  if (mode === "strict" || mode === "none" || mode === "error") {
    return false;
  }
  if (mode === "test-mongo") {
    return true;
  }
  return Boolean(process.env.TEST_MONGODB_URI?.trim());
}

interface PooledAdapterEntry {
  adapter: StorageAdapter;
  fingerprint: string;
}

class StorageRouter {
  private readonly adapterPool = new Map<string, PooledAdapterEntry>();

  public async resolveAdapter(workspaceId: string): Promise<StorageAdapter> {
    const active = await resolveActiveWorkspaceConnector(workspaceId);
    let provider: StorageProvider;
    let fingerprint: string;

    if (active) {
      provider = active.provider;
      fingerprint = active.fingerprint;
    } else if (shouldFallbackToTestMongo()) {
      provider = "test-mongo";
      fingerprint = "test-mongo-default";
    } else {
      throw new StorageError({
        code: "NO_CONNECTOR",
        message: `No active storage connector found for workspace "${workspaceId}".`,
      });
    }

    const poolKey = `${workspaceId}::${provider}`;
    const existing = this.adapterPool.get(poolKey);
    if (existing && existing.fingerprint === fingerprint) {
      return existing.adapter;
    }

    if (existing) {
      await existing.adapter.close().catch(() => {});
    }

    const adapter = await adapterRegistry.create({
      workspaceId,
      provider,
      fingerprint,
    });
    this.adapterPool.set(poolKey, { adapter, fingerprint });
    return adapter;
  }

  public async evictWorkspace(
    workspaceId: string,
    provider?: StorageProvider
  ): Promise<void> {
    evictSessionVault(workspaceId, provider);
    for (const [key, entry] of this.adapterPool.entries()) {
      if (
        key.startsWith(`${workspaceId}::`) &&
        (!provider || key === `${workspaceId}::${provider}`)
      ) {
        await entry.adapter.close().catch(() => {});
        this.adapterPool.delete(key);
      }
    }
  }

  public async testConnection(workspaceId: string): Promise<TestResult> {
    const adapter = await this.resolveAdapter(workspaceId);
    return adapter.testConnection();
  }

  public async health(workspaceId: string): Promise<HealthResult> {
    const adapter = await this.resolveAdapter(workspaceId);
    return adapter.health();
  }

  public async write(
    workspaceId: string,
    kind: PayloadKind,
    payload: StoragePayload,
    meta?: Partial<Omit<WriteMeta, "workspaceId">>
  ): Promise<WriteResult> {
    const fullMeta: WriteMeta = {
      workspaceId,
      id: meta?.id ?? crypto.randomUUID(),
      timestamp: meta?.timestamp ?? new Date().toISOString(),
    };
    const results = await this.writeBatch(workspaceId, kind, [
      { payload, meta: fullMeta },
    ]);
    return results[0];
  }

  public async writeBatch(
    workspaceId: string,
    kind: PayloadKind,
    items: BatchWriteItem[],
    maxRetries = 2
  ): Promise<WriteResult[]> {
    const startedAt = Date.now();
    const adapter = await this.resolveAdapter(workspaceId);

    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        const results = await adapter.writeBatch(kind, items);
        recordZeroRetentionAudit({
          workspaceId,
          provider: adapter.provider,
          kind,
          count: items.length,
          status: "success",
          latencyMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        });
        return results;
      } catch (err) {
        const storageErr =
          err instanceof StorageError
            ? err
            : new StorageError({
                code: "WRITE_FAILED",
                provider: adapter.provider,
                message:
                  err instanceof Error
                    ? redactPayloadAndSecrets(err.message)
                    : "Storage write failed.",
                retryable: true,
              });

        if (storageErr.retryable && attempt <= maxRetries) {
          await sleepMs(200 * Math.pow(2, attempt - 1));
          continue;
        }

        recordZeroRetentionAudit({
          workspaceId,
          provider: adapter.provider,
          kind,
          count: items.length,
          status: "failed",
          latencyMs: Date.now() - startedAt,
          errorCode: storageErr.code,
          timestamp: new Date().toISOString(),
        });
        throw storageErr;
      }
    }
  }
}

export const storageRouter = new StorageRouter();
