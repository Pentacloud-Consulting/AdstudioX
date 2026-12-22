import crypto from "crypto";
import { Readable } from "stream";
import { DRIVE_REQUEST_TIMEOUT_MS } from "../config/constants";
import { recordDriveAuditEvent } from "../models/connector.model";
import type {
  DrivePostDraftPayload,
  DriveReportPayload,
  DriveSentimentScorePayload,
  DriveWriteResult,
} from "../types/drive.types";
import {
  isTransientRetryableDriveError,
  mapDriveApiError,
} from "../utils/errors";
import { escapeDriveQueryLiteral } from "../utils/folder.util";
import { getDriveClientForOrg } from "./drive.service";
import { ensureFolderPath } from "./folder.service";
import {
  chunkRecords,
  serializeRecordsForObject,
  sleepMs,
} from "../../shared/writer.util";

async function uploadBatchIdempotent(params: {
  orgId: string;
  subFolderName: string;
  docs: Record<string, unknown>[];
  dataType: "drafts" | "sentiment" | "reports";
  dataTypeLabel: string;
  enabled: boolean;
  deterministicSeed: string;
}): Promise<DriveWriteResult> {
  const startedAt = Date.now();
  const {
    orgId,
    subFolderName,
    docs,
    dataType,
    dataTypeLabel,
    enabled,
    deterministicSeed,
  } = params;

  const {
    drive,
    rootFolderId,
    rootFolderName,
    pathMapping,
    writePipeline,
  } = await getDriveClientForOrg(orgId);

  if (!enabled) {
    return {
      ok: true,
      skipped: true,
      fileId: "",
      fileName: "",
      folderPath: `${rootFolderName}/${subFolderName}`,
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      reason: `${dataTypeLabel} streaming is disabled in write pipeline settings.`,
    };
  }

  if (docs.length === 0) {
    return {
      ok: true,
      skipped: true,
      fileId: "",
      fileName: "",
      folderPath: `${rootFolderName}/${subFolderName}`,
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      reason: "No records supplied.",
    };
  }

  const now = new Date();
  const segments = [subFolderName];
  if (pathMapping.datePartitioning) {
    segments.push(
      String(now.getUTCFullYear()),
      String(now.getUTCMonth() + 1).padStart(2, "0"),
      String(now.getUTCDate()).padStart(2, "0")
    );
  }

  const targetFolderId = await ensureFolderPath(
    orgId,
    drive,
    rootFolderId,
    segments
  );
  const folderPath = `${rootFolderName}/${segments.join("/")}`;

  const batches = chunkRecords(docs, writePipeline.batchSize);
  const ext = writePipeline.fileFormat === "jsonl" ? "jsonl" : "json";

  let lastFileId = "";
  let lastFileName = "";
  let totalAttempts = 0;

  try {
    for (let idx = 0; idx < batches.length; idx++) {
      const batch = batches[idx];
      const itemId =
        batches.length === 1 ? deterministicSeed : `${deterministicSeed}-${idx + 1}`;
      const safeId = itemId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const fileName = `${safeId}.${ext}`;
      lastFileName = fileName;

      const { body, contentType } = serializeRecordsForObject(
        batch,
        writePipeline.fileFormat
      );

      let attempt = 0;
      let completed = false;

      while (!completed) {
        attempt += 1;
        totalAttempts += 1;
        try {
          // Idempotency check via appProperties before creating
          const existingRes = await drive.files.list(
            {
              q: `appProperties has { key='adstudiox_id' and value='${escapeDriveQueryLiteral(
                safeId
              )}' } and '${escapeDriveQueryLiteral(
                targetFolderId
              )}' in parents and trashed = false`,
              fields: "files(id, name)",
              pageSize: 1,
            },
            { timeout: DRIVE_REQUEST_TIMEOUT_MS }
          );

          const existingFile = existingRes.data.files?.[0];
          if (existingFile?.id) {
            lastFileId = existingFile.id;
            completed = true;
            break;
          }

          const created = await drive.files.create(
            {
              requestBody: {
                name: fileName,
                parents: [targetFolderId],
                mimeType: contentType,
                appProperties: {
                  adstudiox_id: safeId,
                  adstudiox_type: dataType,
                },
              },
              media: {
                mimeType: contentType,
                body: Readable.from([body]),
              },
              fields: "id, name",
            },
            { timeout: DRIVE_REQUEST_TIMEOUT_MS }
          );

          lastFileId = created.data.id ?? "";
          completed = true;
        } catch (err) {
          if (
            !isTransientRetryableDriveError(err) ||
            attempt > writePipeline.retryCount
          ) {
            throw err;
          }
          await sleepMs(150 * Math.pow(2, attempt - 1));
        }
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordDriveAuditEvent({
      orgId,
      action: "write",
      status: "success",
      message: `Uploaded ${docs.length} ${dataTypeLabel} record(s) to Drive (${folderPath}/${lastFileName}).`,
      latencyMs,
      metadata: {
        folderPath,
        fileName: lastFileName,
        recordCount: docs.length,
        attempts: totalAttempts,
      },
    });

    return {
      ok: true,
      fileId: lastFileId,
      fileName: lastFileName,
      folderPath,
      recordCount: docs.length,
      attempts: totalAttempts,
      latencyMs,
    };
  } catch (err) {
    const mapped = mapDriveApiError(err);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordDriveAuditEvent({
      orgId,
      action: "write",
      status: "failed",
      message: `Failed uploading ${dataTypeLabel} to Google Drive: ${mapped.safeMessage}`,
      latencyMs,
      metadata: { errorCode: mapped.code },
    });
    throw mapped;
  }
}

export async function writePostDraft(
  orgId: string,
  drafts: DrivePostDraftPayload | DrivePostDraftPayload[]
): Promise<DriveWriteResult> {
  const { pathMapping, writePipeline } = await getDriveClientForOrg(orgId);
  const list = Array.isArray(drafts) ? drafts : [drafts];
  const seed = list[0]?.draftId || crypto.randomUUID().slice(0, 10);

  return uploadBatchIdempotent({
    orgId,
    subFolderName: pathMapping.draftsFolder,
    docs: list.map((d) => ({ ...d, byosWrittenAt: new Date().toISOString() })),
    dataType: "drafts",
    dataTypeLabel: "post draft",
    enabled: writePipeline.writeDrafts,
    deterministicSeed: seed,
  });
}

export async function writeSentimentScore(
  orgId: string,
  scores: DriveSentimentScorePayload | DriveSentimentScorePayload[]
): Promise<DriveWriteResult> {
  const { pathMapping, writePipeline } = await getDriveClientForOrg(orgId);
  const list = Array.isArray(scores) ? scores : [scores];
  const seed = list[0]?.commentId || crypto.randomUUID().slice(0, 10);

  return uploadBatchIdempotent({
    orgId,
    subFolderName: pathMapping.sentimentFolder,
    docs: list.map((s) => ({ ...s, byosWrittenAt: new Date().toISOString() })),
    dataType: "sentiment",
    dataTypeLabel: "sentiment score",
    enabled: writePipeline.writeSentiment,
    deterministicSeed: seed,
  });
}

export async function writeReport(
  orgId: string,
  reports: DriveReportPayload | DriveReportPayload[]
): Promise<DriveWriteResult> {
  const { pathMapping, writePipeline } = await getDriveClientForOrg(orgId);
  const list = Array.isArray(reports) ? reports : [reports];
  const seed = list[0]?.reportId || crypto.randomUUID().slice(0, 10);

  return uploadBatchIdempotent({
    orgId,
    subFolderName: pathMapping.reportsFolder,
    docs: list.map((r) => ({ ...r, byosWrittenAt: new Date().toISOString() })),
    dataType: "reports",
    dataTypeLabel: "report",
    enabled: writePipeline.writeReports,
    deterministicSeed: seed,
  });
}
