import {
  evictClientForOrg,
  testTemporaryConnection,
} from "../../MongoDB/services/connection.service";
import { checkConnectorHealth } from "../../MongoDB/services/health.service";
import {
  writePostDraft,
  writeReport,
  writeSentimentScore,
} from "../../MongoDB/services/writer.service";
import type {
  PostDraftPayload,
  ReportPayload,
  SentimentScorePayload,
} from "../../MongoDB/types/mongodb.types";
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

function enrichRecord(
  kind: PayloadKind,
  payload: StoragePayload,
  meta: WriteMeta
): Record<string, unknown> {
  return {
    ...payload,
    _id: undefined,
    id: meta.id,
    workspaceId: meta.workspaceId,
    kind,
    writtenAt: meta.timestamp ?? new Date().toISOString(),
  };
}

export class MongoDbStorageAdapter implements StorageAdapter {
  public readonly provider = "mongodb" as const;

  constructor(private readonly workspaceId: string) {}

  public async testConnection(): Promise<TestResult> {
    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "mongodb"
    );
    if (cred.provider !== "mongodb") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "mongodb",
        message: "Invalid MongoDB credential payload.",
      });
    }
    const res = await testTemporaryConnection(cred.uri, cred.dbName);
    return {
      ok: res.ok,
      provider: "mongodb",
      latencyMs: res.latencyMs,
      message: res.ok
        ? `Connected to ${res.maskedHost} (${cred.dbName})`
        : "MongoDB ping failed.",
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
    const docs = items.map((item) =>
      enrichRecord(kind, item.payload, item.meta)
    );

    const res =
      kind === "draft"
        ? await writePostDraft(
            this.workspaceId,
            docs as unknown as PostDraftPayload[]
          )
        : kind === "sentiment"
          ? await writeSentimentScore(
              this.workspaceId,
              docs as unknown as SentimentScorePayload[]
            )
          : await writeReport(
              this.workspaceId,
              docs as unknown as ReportPayload[]
            );

    return items.map((item) => ({
      ok: res.ok,
      provider: "mongodb",
      kind,
      id: item.meta.id,
      skipped: res.skipped,
      reason: res.reason,
      destination: res.collection,
      attempts: res.attempts,
      latencyMs: res.latencyMs,
    }));
  }

  public async health(): Promise<HealthResult> {
    const res = await checkConnectorHealth(this.workspaceId);
    if (!res) {
      return {
        ok: false,
        provider: "mongodb",
        status: "disconnected",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: "MongoDB connector not configured.",
      };
    }
    return {
      ok: res.status === "connected",
      provider: "mongodb",
      status:
        res.status === "connected"
          ? "healthy"
          : res.status === "disconnected"
            ? "disconnected"
            : "error",
      latencyMs: res.lastLatencyMs,
      checkedAt: res.lastTestedAt ?? new Date().toISOString(),
      message: res.lastError ?? `MongoDB status: ${res.status}`,
    };
  }

  public async close(): Promise<void> {
    await evictClientForOrg(this.workspaceId);
  }
}
