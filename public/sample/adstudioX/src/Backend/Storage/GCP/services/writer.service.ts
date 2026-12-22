import crypto from "crypto";
import { recordGcpAuditEvent } from "../models/connector.model";
import type {
  GcsPostDraftPayload,
  GcsReportPayload,
  GcsSentimentScorePayload,
  GcsWriteResult,
} from "../types/gcp.types";
import { mapGcsSdkError } from "../utils/errors";
import { withGcsTimeout } from "./auth.service";
import { getPooledGcsClientForOrg } from "./gcs.service";
import {
  buildUtcDateObjectKey,
  chunkRecords,
  executeWithExponentialBackoff,
  serializeRecordsForObject,
} from "../../shared/writer.util";

async function uploadBatchesToGcs<TDoc extends Record<string, unknown>>(params: {
  orgId: string;
  subPrefix: string;
  docs: TDoc[];
  dataTypeLabel: string;
  enabled: boolean;
}): Promise<GcsWriteResult> {
  const startedAt = Date.now();
  const { orgId, subPrefix, docs, dataTypeLabel, enabled } = params;
  const { storage, bucketName, pathMapping, writePipeline, maskedBucket } =
    await getPooledGcsClientForOrg(orgId);

  if (!enabled) {
    return {
      ok: true,
      skipped: true,
      bucket: maskedBucket,
      objectKey: "",
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      encryptionMode: writePipeline.encryptionMode,
      reason: `${dataTypeLabel} streaming is disabled in write pipeline settings.`,
    };
  }

  if (docs.length === 0) {
    return {
      ok: true,
      skipped: true,
      bucket: maskedBucket,
      objectKey: "",
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      encryptionMode: writePipeline.encryptionMode,
      reason: "No records supplied.",
    };
  }

  const bucket = storage.bucket(bucketName);
  const batches = chunkRecords(docs, writePipeline.batchSize);
  let totalAttempts = 0;
  let lastObjectKey = "";

  try {
    for (let idx = 0; idx < batches.length; idx++) {
      const batch = batches[idx];
      const objectKey = buildUtcDateObjectKey({
        basePrefix: pathMapping.basePrefix,
        subPrefix,
        recordId: `${crypto.randomUUID().slice(0, 8)}-${idx + 1}`,
        format: writePipeline.fileFormat,
      });
      lastObjectKey = objectKey;

      const { body, contentType } = serializeRecordsForObject(
        batch,
        writePipeline.fileFormat
      );

      const { attempts } = await executeWithExponentialBackoff(
        () =>
          withGcsTimeout(
            bucket.file(objectKey).save(body, {
              contentType,
              resumable: false,
              ...(writePipeline.encryptionMode === "cmek" &&
              writePipeline.kmsKeyName.trim()
                ? { kmsKeyName: writePipeline.kmsKeyName.trim() }
                : {}),
            })
          ),
        writePipeline.retryCount
      );
      totalAttempts += attempts;
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordGcpAuditEvent({
      orgId,
      action: "write",
      status: "success",
      message: `Wrote ${docs.length} ${dataTypeLabel} record(s) directly to gs://${maskedBucket}/${lastObjectKey}.`,
      latencyMs,
      metadata: {
        bucket: maskedBucket,
        format: writePipeline.fileFormat,
        encryptionMode: writePipeline.encryptionMode,
        recordCount: docs.length,
        attempts: totalAttempts,
      },
    });

    return {
      ok: true,
      bucket: maskedBucket,
      objectKey: lastObjectKey,
      recordCount: docs.length,
      attempts: totalAttempts,
      latencyMs,
      encryptionMode: writePipeline.encryptionMode,
    };
  } catch (err) {
    const mapped = mapGcsSdkError(err);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordGcpAuditEvent({
      orgId,
      action: "write",
      status: "failed",
      message: `Failed writing ${dataTypeLabel} to gs://${maskedBucket}: ${mapped.safeMessage}`,
      latencyMs,
      metadata: { errorCode: mapped.code },
    });
    throw mapped;
  }
}

export async function writePostDraft(
  orgId: string,
  drafts: GcsPostDraftPayload | GcsPostDraftPayload[]
): Promise<GcsWriteResult> {
  const { pathMapping, writePipeline } = await getPooledGcsClientForOrg(orgId);
  const docs = (Array.isArray(drafts) ? drafts : [drafts]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return uploadBatchesToGcs({
    orgId,
    subPrefix: pathMapping.draftsPrefix,
    docs,
    dataTypeLabel: "post draft",
    enabled: writePipeline.writeDrafts,
  });
}

export async function writeSentimentScore(
  orgId: string,
  scores: GcsSentimentScorePayload | GcsSentimentScorePayload[]
): Promise<GcsWriteResult> {
  const { pathMapping, writePipeline } = await getPooledGcsClientForOrg(orgId);
  const docs = (Array.isArray(scores) ? scores : [scores]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return uploadBatchesToGcs({
    orgId,
    subPrefix: pathMapping.sentimentPrefix,
    docs,
    dataTypeLabel: "sentiment score",
    enabled: writePipeline.writeSentiment,
  });
}

export async function writeReport(
  orgId: string,
  reports: GcsReportPayload | GcsReportPayload[]
): Promise<GcsWriteResult> {
  const { pathMapping, writePipeline } = await getPooledGcsClientForOrg(orgId);
  const docs = (Array.isArray(reports) ? reports : [reports]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return uploadBatchesToGcs({
    orgId,
    subPrefix: pathMapping.reportsPrefix,
    docs,
    dataTypeLabel: "report",
    enabled: writePipeline.writeReports,
  });
}
