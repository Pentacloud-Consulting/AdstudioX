import { getDecryptedGcpCredentialsInMemory } from "../../GCP/models/connector.model";
import {
  evictGcsClientForOrg,
  testGcsConnectionChecks,
} from "../../GCP/services/gcs.service";
import { checkGcpConnectorHealth } from "../../GCP/services/health.service";
import {
  writePostDraft,
  writeReport,
  writeSentimentScore,
} from "../../GCP/services/writer.service";
import type {
  GcsPostDraftPayload,
  GcsReportPayload,
  GcsSentimentScorePayload,
} from "../../GCP/types/gcp.types";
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
    id: meta.id,
    workspaceId: meta.workspaceId,
    kind,
    writtenAt: meta.timestamp ?? new Date().toISOString(),
  };
}

export class GcsStorageAdapter implements StorageAdapter {
  public readonly provider = "gcs" as const;

  constructor(private readonly workspaceId: string) {}

  public async testConnection(): Promise<TestResult> {
    const saved = await getDecryptedGcpCredentialsInMemory(this.workspaceId);
    const res = await testGcsConnectionChecks({
      location: saved.location,
      prefix: saved.pathMapping.basePrefix,
      credentials: saved.credentials,
      expectedVerificationToken: saved.verificationToken,
    });
    return {
      ok: res.ok,
      provider: "gcs",
      latencyMs: res.latencyMs,
      message: res.ok
        ? `Verified GCS bucket (${saved.credentials.projectId})`
        : "GCS permission check failed.",
      checks: res.checks,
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
            docs as unknown as GcsPostDraftPayload[]
          )
        : kind === "sentiment"
          ? await writeSentimentScore(
              this.workspaceId,
              docs as unknown as GcsSentimentScorePayload[]
            )
          : await writeReport(
              this.workspaceId,
              docs as unknown as GcsReportPayload[]
            );

    return items.map((item) => ({
      ok: res.ok,
      provider: "gcs",
      kind,
      id: item.meta.id,
      skipped: res.skipped,
      reason: res.reason,
      destination: res.objectKey || res.bucket,
      attempts: res.attempts,
      latencyMs: res.latencyMs,
    }));
  }

  public async health(): Promise<HealthResult> {
    const res = await checkGcpConnectorHealth(this.workspaceId);
    if (!res) {
      return {
        ok: false,
        provider: "gcs",
        status: "disconnected",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: "GCP GCS connector not configured.",
      };
    }
    return {
      ok: res.status === "connected",
      provider: "gcs",
      status:
        res.status === "connected"
          ? "healthy"
          : res.status === "disconnected"
            ? "disconnected"
            : "error",
      latencyMs: res.lastLatencyMs,
      checkedAt: res.lastTestedAt ?? new Date().toISOString(),
      message: res.lastError ?? `GCP GCS status: ${res.status}`,
    };
  }

  public async close(): Promise<void> {
    evictGcsClientForOrg(this.workspaceId);
  }
}
