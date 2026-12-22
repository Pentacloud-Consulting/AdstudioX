import crypto from "crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { AWS_REQUEST_TIMEOUT_MS } from "../config/constants";
import type {
  S3FileFormat,
  S3PostDraftPayload,
  S3ReportPayload,
  S3SentimentScorePayload,
  S3WriteResult,
} from "../types/aws.types";
import { buildDatePartitionedS3Key } from "../utils/bucket.util";
import { mapAwsSdkError } from "../utils/errors";
import { recordAwsAuditEvent } from "./audit.service";
import { getS3ClientForOrg } from "./s3.service";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function serializePayload(
  items: Record<string, unknown>[],
  fileFormat: S3FileFormat
): { body: string; contentType: string } {
  if (fileFormat === "jsonl") {
    return {
      body: items.map((row) => JSON.stringify(row)).join("\n") + "\n",
      contentType: "application/x-ndjson",
    };
  }

  return {
    body: JSON.stringify(items.length === 1 ? items[0] : items, null, 2),
    contentType: "application/json",
  };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const safeSize = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

async function putBatchesToS3<TDoc extends Record<string, unknown>>(params: {
  orgId: string;
  subPrefix: string;
  docs: TDoc[];
  dataTypeLabel: string;
  enabled: boolean;
}): Promise<S3WriteResult> {
  const startedAt = Date.now();
  const { orgId, subPrefix, docs, dataTypeLabel, enabled } = params;
  const { client, bucketName, pathMapping, writePipeline, maskedBucket } =
    await getS3ClientForOrg(orgId);

  if (!enabled) {
    return {
      ok: true,
      skipped: true,
      bucket: maskedBucket,
      key: "",
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      sseMode: writePipeline.sseMode,
      reason: `${dataTypeLabel} streaming is disabled in write pipeline settings.`,
    };
  }

  if (docs.length === 0) {
    return {
      ok: true,
      skipped: true,
      bucket: maskedBucket,
      key: "",
      recordCount: 0,
      attempts: 0,
      latencyMs: 0,
      sseMode: writePipeline.sseMode,
      reason: "No records supplied.",
    };
  }

  const batches = chunkArray(docs, writePipeline.batchSize);
  let totalAttempts = 0;
  let lastKey = "";

  try {
    for (let idx = 0; idx < batches.length; idx++) {
      const batch = batches[idx];
      const batchKey = buildDatePartitionedS3Key({
        basePrefix: pathMapping.basePrefix,
        subPrefix,
        recordId: `${crypto.randomUUID().slice(0, 8)}-${idx + 1}`,
        fileFormat: writePipeline.fileFormat,
      });
      lastKey = batchKey;

      const { body, contentType } = serializePayload(
        batch,
        writePipeline.fileFormat
      );

      let attempt = 0;
      let uploaded = false;

      while (!uploaded) {
        attempt += 1;
        totalAttempts += 1;
        try {
          await client.send(
            new PutObjectCommand({
              Bucket: bucketName,
              Key: batchKey,
              Body: body,
              ContentType: contentType,
              ServerSideEncryption: writePipeline.sseMode,
              ...(writePipeline.sseMode === "aws:kms" &&
              writePipeline.kmsKeyArn.trim()
                ? { SSEKMSKeyId: writePipeline.kmsKeyArn.trim() }
                : {}),
            }),
            { abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS) }
          );
          uploaded = true;
        } catch (err) {
          if (attempt > writePipeline.retryCount) {
            throw err;
          }
          await sleep(150 * Math.pow(2, attempt - 1));
        }
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordAwsAuditEvent({
      orgId,
      action: "write",
      status: "success",
      message: `Wrote ${docs.length} ${dataTypeLabel} record(s) directly to s3://${maskedBucket}/${lastKey}.`,
      latencyMs,
      metadata: {
        bucket: maskedBucket,
        format: writePipeline.fileFormat,
        sseMode: writePipeline.sseMode,
        recordCount: docs.length,
        attempts: totalAttempts,
      },
    });

    return {
      ok: true,
      bucket: maskedBucket,
      key: lastKey,
      recordCount: docs.length,
      attempts: totalAttempts,
      latencyMs,
      sseMode: writePipeline.sseMode,
    };
  } catch (err) {
    const mapped = mapAwsSdkError(err, "s3");
    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordAwsAuditEvent({
      orgId,
      action: "write",
      status: "failed",
      message: `Failed writing ${dataTypeLabel} to s3://${maskedBucket}: ${mapped.safeMessage}`,
      latencyMs,
      metadata: {
        errorCode: mapped.code,
      },
    });
    throw mapped;
  }
}

export async function writePostDraft(
  orgId: string,
  drafts: S3PostDraftPayload | S3PostDraftPayload[]
): Promise<S3WriteResult> {
  const { pathMapping, writePipeline } = await getS3ClientForOrg(orgId);
  const docs = (Array.isArray(drafts) ? drafts : [drafts]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return putBatchesToS3({
    orgId,
    subPrefix: pathMapping.draftsPrefix,
    docs,
    dataTypeLabel: "post draft",
    enabled: writePipeline.writeDrafts,
  });
}

export async function writeSentimentScore(
  orgId: string,
  scores: S3SentimentScorePayload | S3SentimentScorePayload[]
): Promise<S3WriteResult> {
  const { pathMapping, writePipeline } = await getS3ClientForOrg(orgId);
  const docs = (Array.isArray(scores) ? scores : [scores]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return putBatchesToS3({
    orgId,
    subPrefix: pathMapping.sentimentPrefix,
    docs,
    dataTypeLabel: "sentiment score",
    enabled: writePipeline.writeSentiment,
  });
}

export async function writeReport(
  orgId: string,
  reports: S3ReportPayload | S3ReportPayload[]
): Promise<S3WriteResult> {
  const { pathMapping, writePipeline } = await getS3ClientForOrg(orgId);
  const docs = (Array.isArray(reports) ? reports : [reports]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return putBatchesToS3({
    orgId,
    subPrefix: pathMapping.reportsPrefix,
    docs,
    dataTypeLabel: "report",
    enabled: writePipeline.writeReports,
  });
}
