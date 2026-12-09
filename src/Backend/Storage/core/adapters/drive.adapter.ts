import { testDriveConnectionChecks } from "../../Google Drive/services/drive.service";
import { checkDriveConnectorHealth } from "../../Google Drive/services/health.service";
import {
  writePostDraft,
  writeReport,
  writeSentimentScore,
} from "../../Google Drive/services/writer.service";
import type {
  DrivePostDraftPayload,
  DriveReportPayload,
  DriveSentimentScorePayload,
} from "../../Google Drive/types/drive.types";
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

export class DriveStorageAdapter implements StorageAdapter {
  public readonly provider = "drive" as const;

  constructor(private readonly workspaceId: string) {}

  public async testConnection(): Promise<TestResult> {
    const res = await testDriveConnectionChecks(this.workspaceId);
    return {
      ok: res.ok,
      provider: "drive",
      latencyMs: res.latencyMs,
      message: res.ok
        ? "Google Drive write/delete probe passed."
        : "Google Drive verification failed.",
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
            docs as unknown as DrivePostDraftPayload[]
          )
        : kind === "sentiment"
          ? await writeSentimentScore(
              this.workspaceId,
              docs as unknown as DriveSentimentScorePayload[]
            )
          : await writeReport(
              this.workspaceId,
              docs as unknown as DriveReportPayload[]
            );

    return items.map((item) => ({
      ok: res.ok,
      provider: "drive",
      kind,
      id: item.meta.id,
      skipped: res.skipped,
      reason: res.reason,
      destination: res.fileName || res.folderPath,
      attempts: res.attempts,
      latencyMs: res.latencyMs,
    }));
  }

  public async health(): Promise<HealthResult> {
    const res = await checkDriveConnectorHealth(this.workspaceId);
    if (!res) {
      return {
        ok: false,
        provider: "drive",
        status: "disconnected",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message: "Google Drive connector not configured.",
      };
    }
    return {
      ok: res.status === "connected",
      provider: "drive",
      status:
        res.status === "connected"
          ? "healthy"
          : res.status === "reauth_required"
            ? "reauth_required"
            : res.status === "disconnected"
              ? "disconnected"
              : "error",
      latencyMs: res.lastLatencyMs,
      checkedAt: res.lastTestedAt ?? new Date().toISOString(),
      message: res.lastError ?? `Google Drive status: ${res.status}`,
    };
  }

  public async close(): Promise<void> {
    // Drive access tokens are short-lived and cached in token.service with TTL.
  }
}
