import { checkAwsConnectorHealth } from "../../AWS/services/health.service";
import {
  evictS3ClientForOrg,
  testS3ConnectionPermissions,
} from "../../AWS/services/s3.service";
import { getDecryptedAwsCredentialsInMemory } from "../../AWS/services/vault.service";
import {
  writePostDraft,
  writeReport,
  writeSentimentScore,
} from "../../AWS/services/writer.service";
import type {
  S3PostDraftPayload,
  S3ReportPayload,
  S3SentimentScorePayload,
} from "../../AWS/types/aws.types";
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

export class S3StorageAdapter implements StorageAdapter {
  public readonly provider = "s3" as const;

  constructor(private readonly workspaceId: string) {}

  public async testConnection(): Promise<TestResult> {
    const saved = await getDecryptedAwsCredentialsInMemory(this.workspaceId);
    const res = await testS3ConnectionPermissions({
      orgId: this.workspaceId,
      region: saved.region,
      prefix: saved.pathMapping.basePrefix,
      credentials: saved.credentials,
    });
    return {
      ok: res.ok,
      provider: "s3",
      latencyMs: res.latencyMs,
      message: res.ok
        ? `Verified S3 bucket (${saved.region})`
        : "S3 permission check failed.",
      checks: [
        {
          name: "HeadBucket",
          passed: res.permissions.headBucket,
          message: res.permissions.headBucket
            ? "Bucket reachable"
            : "HeadBucket failed",
        },
        {
          name: "PutObject & DeleteObject",
          passed: res.permissions.putObject && res.permissions.deleteObject,
          message:
            res.permissions.putObject && res.permissions.deleteObject
              ? "Write/delete verified"
              : "Write/delete probe failed",
        },
      ],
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
            docs as unknown as S3PostDraftPayload[]
          )
        : kind === "sentiment"
          ? await writeSentimentScore(
              this.workspaceId,
              docs as unknown as S3SentimentScorePayload[]
            )
          : await writeReport(
              this.workspaceId,
              docs as unknown as S3ReportPayload[]
            );

    return items.map((item) => ({
      ok: res.ok,
      provider: "s3",
      kind,
      id: item.meta.id,
      skipped: res.skipped,
      reason: res.reason,
      destination: res.key || res.bucket,
      attempts: res.attempts,
      latencyMs: res.latencyMs,
    }));
  }

  public async health(): Promise<HealthResult> {
    const res = await checkAwsConnectorHealth(this.workspaceId);
    if (!res) {
      return {
        ok: false,
        provider: "s3",
        status: "disconnected",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: "AWS S3 connector not configured.",
      };
    }
    return {
      ok: res.status === "connected",
      provider: "s3",
      status:
        res.status === "connected"
          ? "healthy"
          : res.status === "disconnected"
            ? "disconnected"
            : "error",
      latencyMs: res.lastLatencyMs,
      checkedAt: res.lastTestedAt ?? new Date().toISOString(),
      message: res.lastError ?? `AWS S3 status: ${res.status}`,
    };
  }

  public async close(): Promise<void> {
    evictS3ClientForOrg(this.workspaceId);
  }
}
