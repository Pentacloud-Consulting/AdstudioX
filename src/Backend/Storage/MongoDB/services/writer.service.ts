import type { OptionalUnlessRequiredId } from "mongodb";
import type {
  PostDraftPayload,
  ReportPayload,
  SentimentScorePayload,
  WriteBatchResult,
} from "../types/mongodb.types";
import { mapDriverError } from "../utils/errors";
import { recordAuditEvent } from "./audit.service";
import { getClientForOrg } from "./connection.service";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const safeSize = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

async function insertWithRetry<TDoc extends Record<string, unknown>>(params: {
  orgId: string;
  collectionName: string;
  docs: TDoc[];
  dataTypeLabel: string;
  enabled: boolean;
}): Promise<WriteBatchResult> {
  const startedAt = Date.now();
  const { orgId, collectionName, docs, dataTypeLabel, enabled } = params;

  if (!enabled) {
    return {
      ok: true,
      skipped: true,
      collection: collectionName,
      insertedCount: 0,
      attempts: 0,
      latencyMs: 0,
      reason: `${dataTypeLabel} streaming is disabled in write settings.`,
    };
  }

  if (docs.length === 0) {
    return {
      ok: true,
      skipped: true,
      collection: collectionName,
      insertedCount: 0,
      attempts: 0,
      latencyMs: 0,
      reason: "No documents supplied.",
    };
  }

  const { db, writeSettings } = await getClientForOrg(orgId);
  const collection = db.collection<TDoc>(collectionName);
  const batches = chunkArray(docs, writeSettings.batchSize);

  let totalInserted = 0;
  let totalAttempts = 0;

  try {
    for (const batch of batches) {
      let attempt = 0;
      let batchInserted = false;

      while (!batchInserted) {
        attempt += 1;
        totalAttempts += 1;
        try {
          const result = await collection.insertMany(
            batch as OptionalUnlessRequiredId<TDoc>[],
            { ordered: false }
          );
          totalInserted += result.insertedCount;
          batchInserted = true;
        } catch (err) {
          if (attempt > writeSettings.retryCount) {
            throw err;
          }
          const backoffMs = 150 * Math.pow(2, attempt - 1);
          await sleep(backoffMs);
        }
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordAuditEvent({
      orgId,
      action: "write",
      status: "success",
      message: `Wrote ${totalInserted} ${dataTypeLabel} record(s) directly to "${collectionName}".`,
      latencyMs,
      metadata: {
        collection: collectionName,
        insertedCount: totalInserted,
        attempts: totalAttempts,
      },
    });

    return {
      ok: true,
      collection: collectionName,
      insertedCount: totalInserted,
      attempts: totalAttempts,
      latencyMs,
    };
  } catch (err) {
    const mapped = mapDriverError(err);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    await recordAuditEvent({
      orgId,
      action: "write",
      status: "failed",
      message: `Failed writing ${dataTypeLabel} to "${collectionName}": ${mapped.safeMessage}`,
      latencyMs,
      metadata: {
        collection: collectionName,
        errorCode: mapped.code,
      },
    });
    throw mapped;
  }
}

export async function writePostDraft(
  orgId: string,
  drafts: PostDraftPayload | PostDraftPayload[]
): Promise<WriteBatchResult> {
  const { collectionMapping, writeSettings } = await getClientForOrg(orgId);
  const docs = (Array.isArray(drafts) ? drafts : [drafts]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return insertWithRetry({
    orgId,
    collectionName: collectionMapping.postDrafts,
    docs,
    dataTypeLabel: "post draft",
    enabled: writeSettings.writeDrafts,
  });
}

export async function writeSentimentScore(
  orgId: string,
  scores: SentimentScorePayload | SentimentScorePayload[]
): Promise<WriteBatchResult> {
  const { collectionMapping, writeSettings } = await getClientForOrg(orgId);
  const docs = (Array.isArray(scores) ? scores : [scores]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return insertWithRetry({
    orgId,
    collectionName: collectionMapping.sentimentScores,
    docs,
    dataTypeLabel: "sentiment score",
    enabled: writeSettings.writeSentiment,
  });
}

export async function writeReport(
  orgId: string,
  reports: ReportPayload | ReportPayload[]
): Promise<WriteBatchResult> {
  const { collectionMapping, writeSettings } = await getClientForOrg(orgId);
  const docs = (Array.isArray(reports) ? reports : [reports]).map((item) => ({
    ...item,
    byosWrittenAt: new Date().toISOString(),
  }));

  return insertWithRetry({
    orgId,
    collectionName: collectionMapping.reports,
    docs,
    dataTypeLabel: "report",
    enabled: writeSettings.writeReports,
  });
}
