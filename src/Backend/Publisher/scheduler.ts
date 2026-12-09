import { ObjectId } from "mongodb";
import {
  getCollections,
  PostDraftMediaItem,
  ScheduledPostDoc,
  ScheduledPostStatus,
} from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import {
  getWorkspaceMediaAssets,
  SanitizedMediaAsset,
  sanitizeMediaAsset,
} from "@/Backend/Media/storage";
import { validateFacebookPostInput } from "@/Backend/Meta/facebookPublisher";
import { validateInstagramPostInput } from "@/Backend/Meta/instagramPublisher";
import { SerializedPublishRecord } from "@/Backend/Publisher/draftsAndHistory";
import { executeMultiPlatformPublish } from "@/Backend/Publisher/publishOrchestrator";
import { safeLog } from "@/Backend/Security/logger";

export interface HydratedScheduledPost {
  id: string;
  title: string;
  content: string;
  selectedConnectionIds: string[];
  mediaAssets: SanitizedMediaAsset[];
  scheduledForUtc: string;
  timezone: string;
  localDate: string;
  localTime: string;
  status: ScheduledPostStatus;
  publishBatchId?: string | null;
  lastError?: string | null;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
  records: SerializedPublishRecord[];
}

function getTzParts(
  utcMs: number,
  timezone: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") {
      map[p.type] = Number(p.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Converts a wall-clock YYYY-MM-DD + HH:mm in a given IANA timezone to a UTC Date,
 * iterating twice to resolve Daylight Saving Time offsets accurately.
 */
export function convertLocalDateTimeToUtc(
  localDate: string,
  localTime: string,
  timezone: string
): Date {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(localTime.trim());

  if (!dateMatch) {
    throw new Error("Please select a valid scheduled date (YYYY-MM-DD).");
  }
  if (!timeMatch) {
    throw new Error("Please select a valid scheduled time (HH:MM).");
  }

  const tz = timezone.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
  } catch {
    throw new Error(`Unsupported timezone "${tz}".`);
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    throw new Error("Invalid scheduled date or time values.");
  }

  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guessUtc = targetAsUtc;

  for (let i = 0; i < 2; i++) {
    const tzWall = getTzParts(guessUtc, tz);
    const renderedUtc = Date.UTC(
      tzWall.year,
      tzWall.month - 1,
      tzWall.day,
      tzWall.hour,
      tzWall.minute,
      tzWall.second
    );
    guessUtc += targetAsUtc - renderedUtc;
  }

  return new Date(guessUtc);
}

async function validateAndResolveScheduleInputs(params: {
  workspaceId: string;
  content: string;
  selectedConnectionIds: string[];
  mediaAssetIds: string[];
  localDate: string;
  localTime: string;
  timezone: string;
}): Promise<{
  scheduledForUtc: Date;
  mediaItems: PostDraftMediaItem[];
  trimmedContent: string;
}> {
  if (params.selectedConnectionIds.length === 0) {
    throw new Error("Select at least one connected Facebook or Instagram account.");
  }

  const validConnIds = params.selectedConnectionIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validConnIds.length !== params.selectedConnectionIds.length) {
    throw new Error("One or more selected social connections are invalid.");
  }

  const wsId = new ObjectId(params.workspaceId);
  const { socialConnections } = await getCollections();
  const conns = await socialConnections
    .find({ _id: { $in: validConnIds }, workspaceId: wsId })
    .toArray();

  if (conns.length !== validConnIds.length) {
    throw new Error(
      "Unauthorized: selected social accounts do not belong to your workspace."
    );
  }

  const mediaAssets = await getWorkspaceMediaAssets(
    params.workspaceId,
    params.mediaAssetIds
  );

  const hasFacebook = conns.some((c) => c.platform === "facebook");
  const hasInstagram = conns.some((c) => c.platform === "instagram");
  const trimmedContent = params.content.trim();

  if (hasFacebook) {
    validateFacebookPostInput(trimmedContent, mediaAssets);
  }
  if (hasInstagram) {
    validateInstagramPostInput(trimmedContent, mediaAssets);
  }

  const scheduledForUtc = convertLocalDateTimeToUtc(
    params.localDate,
    params.localTime,
    params.timezone
  );

  if (scheduledForUtc.getTime() <= Date.now()) {
    throw new Error("Scheduled date and time must be in the future.");
  }

  const mediaItems: PostDraftMediaItem[] = mediaAssets.map((a, idx) => ({
    assetId: a._id!.toHexString(),
    order: idx,
  }));

  return {
    scheduledForUtc,
    mediaItems,
    trimmedContent: params.content,
  };
}

async function hydrateScheduledPosts(
  workspaceId: ObjectId,
  docs: ScheduledPostDoc[]
): Promise<HydratedScheduledPost[]> {
  if (docs.length === 0) return [];
  const { mediaAssets, publishRecords } = await getCollections();

  const allAssetIds = Array.from(
    new Set(
      docs
        .flatMap((d) => (d.mediaItems || []).map((m) => m.assetId))
        .filter((id) => ObjectId.isValid(id))
    )
  ).map((id) => new ObjectId(id));

  const batchIds = docs
    .map((d) => d.publishBatchId)
    .filter((b): b is ObjectId => Boolean(b));

  const [assetDocs, recordDocs] = await Promise.all([
    allAssetIds.length > 0
      ? mediaAssets
          .find({ _id: { $in: allAssetIds }, workspaceId })
          .toArray()
      : Promise.resolve([]),
    batchIds.length > 0
      ? publishRecords
          .find({ workspaceId, batchId: { $in: batchIds } })
          .sort({ createdAt: 1 })
          .toArray()
      : Promise.resolve([]),
  ]);

  const assetMap = new Map(
    assetDocs.map((a) => [a._id!.toHexString(), sanitizeMediaAsset(a)])
  );

  const recordsByBatch = new Map<string, SerializedPublishRecord[]>();
  for (const r of recordDocs) {
    const bKey = r.batchId.toHexString();
    const list = recordsByBatch.get(bKey) || [];
    list.push({
      id: r._id!.toHexString(),
      batchId: bKey,
      connectionId: r.connectionId.toHexString(),
      platform: r.platform,
      externalAccountId: r.externalAccountId,
      accountName: r.accountName,
      content: r.content,
      mediaRefs: r.mediaRefs || [],
      metaPostId: r.metaPostId || null,
      postUrl: r.postUrl || null,
      status: r.status,
      errorCode: r.errorCode || null,
      errorMessage: r.errorMessage || null,
      createdAt: r.createdAt.toISOString(),
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
    });
    recordsByBatch.set(bKey, list);
  }

  return docs.map((doc) => {
    const sortedMedia = [...(doc.mediaItems || [])]
      .sort((a, b) => a.order - b.order)
      .map((item) => assetMap.get(item.assetId))
      .filter((a): a is SanitizedMediaAsset => Boolean(a));

    const bKey = doc.publishBatchId ? doc.publishBatchId.toHexString() : null;

    return {
      id: doc._id!.toHexString(),
      title: doc.title,
      content: doc.content,
      selectedConnectionIds: doc.selectedConnectionIds || [],
      mediaAssets: sortedMedia,
      scheduledForUtc: doc.scheduledForUtc.toISOString(),
      timezone: doc.timezone,
      localDate: doc.localDate,
      localTime: doc.localTime,
      status: doc.status,
      publishBatchId: bKey,
      lastError: doc.lastError || null,
      attemptCount: doc.attemptCount || 0,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
      records: bKey ? recordsByBatch.get(bKey) || [] : [],
    };
  });
}

export async function createScheduledPost(params: {
  workspaceId: string;
  userId: string;
  title?: string;
  content: string;
  selectedConnectionIds: string[];
  mediaAssetIds: string[];
  localDate: string;
  localTime: string;
  timezone: string;
  requestOrigin?: string;
}): Promise<HydratedScheduledPost> {
  const { scheduledForUtc, mediaItems, trimmedContent } =
    await validateAndResolveScheduleInputs(params);

  const wsId = new ObjectId(params.workspaceId);
  const now = new Date();
  const doc: ScheduledPostDoc = {
    workspaceId: wsId,
    userId: new ObjectId(params.userId),
    title:
      params.title?.trim() ||
      trimmedContent.trim().slice(0, 60) ||
      "Scheduled Social Post",
    content: trimmedContent,
    selectedConnectionIds: params.selectedConnectionIds,
    mediaItems,
    scheduledForUtc,
    timezone: params.timezone.trim() || "UTC",
    localDate: params.localDate.trim(),
    localTime: params.localTime.trim(),
    status: "scheduled",
    publishBatchId: null,
    lastError: null,
    attemptCount: 0,
    requestOrigin: params.requestOrigin,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
  };

  const { scheduledPosts } = await getCollections();
  const inserted = await scheduledPosts.insertOne(doc);
  doc._id = inserted.insertedId;

  const [hydrated] = await hydrateScheduledPosts(wsId, [doc]);
  return hydrated;
}

export async function listWorkspaceScheduledPosts(
  workspaceId: string
): Promise<HydratedScheduledPost[]> {
  try {
    await processDueScheduledPosts({ workspaceId });
  } catch (err) {
    safeLog("warn", "scheduler.list.tick_error", {
      workspaceId,
      message: err instanceof Error ? err.message : "unknown",
    });
  }

  const { scheduledPosts } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const docs = await scheduledPosts
    .find({ workspaceId: wsId })
    .sort({ scheduledForUtc: 1, createdAt: -1 })
    .limit(100)
    .toArray();

  return hydrateScheduledPosts(wsId, docs);
}

export async function updateWorkspaceScheduledPost(params: {
  workspaceId: string;
  scheduleId: string;
  action?: "edit" | "cancel";
  title?: string;
  content?: string;
  selectedConnectionIds?: string[];
  mediaAssetIds?: string[];
  localDate?: string;
  localTime?: string;
  timezone?: string;
  requestOrigin?: string;
}): Promise<HydratedScheduledPost> {
  if (!ObjectId.isValid(params.scheduleId)) {
    throw new Error("Invalid scheduled post ID.");
  }

  const { scheduledPosts } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const schedId = new ObjectId(params.scheduleId);

  const existing = await scheduledPosts.findOne({
    _id: schedId,
    workspaceId: wsId,
  });
  if (!existing) {
    throw new Error("Scheduled post not found in this workspace.");
  }

  if (existing.status === "publishing" || existing.status === "published") {
    throw new Error(
      `Cannot modify a post that is already ${existing.status}.`
    );
  }

  if (params.action === "cancel") {
    const now = new Date();
    const updated = await scheduledPosts.findOneAndUpdate(
      { _id: schedId, workspaceId: wsId, status: { $ne: "publishing" } },
      { $set: { status: "cancelled", updatedAt: now } },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw new Error("Could not cancel scheduled post.");
    }
    const [hydrated] = await hydrateScheduledPosts(wsId, [updated]);
    return hydrated;
  }

  const nextContent =
    typeof params.content === "string" ? params.content : existing.content;
  const nextConns =
    params.selectedConnectionIds ?? existing.selectedConnectionIds;
  const nextMedia =
    params.mediaAssetIds ?? existing.mediaItems.map((m) => m.assetId);
  const nextDate = params.localDate ?? existing.localDate;
  const nextTime = params.localTime ?? existing.localTime;
  const nextTz = params.timezone ?? existing.timezone;

  const { scheduledForUtc, mediaItems, trimmedContent } =
    await validateAndResolveScheduleInputs({
      workspaceId: params.workspaceId,
      content: nextContent,
      selectedConnectionIds: nextConns,
      mediaAssetIds: nextMedia,
      localDate: nextDate,
      localTime: nextTime,
      timezone: nextTz,
    });

  const now = new Date();
  const updated = await scheduledPosts.findOneAndUpdate(
    { _id: schedId, workspaceId: wsId, status: { $nin: ["publishing", "published"] } },
    {
      $set: {
        title:
          params.title?.trim() ||
          trimmedContent.trim().slice(0, 60) ||
          existing.title,
        content: trimmedContent,
        selectedConnectionIds: nextConns,
        mediaItems,
        scheduledForUtc,
        timezone: nextTz.trim(),
        localDate: nextDate.trim(),
        localTime: nextTime.trim(),
        status: "scheduled",
        lastError: null,
        requestOrigin: params.requestOrigin || existing.requestOrigin,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new Error("Scheduled post could not be updated.");
  }

  const [hydrated] = await hydrateScheduledPosts(wsId, [updated]);
  return hydrated;
}

export async function deleteWorkspaceScheduledPost(params: {
  workspaceId: string;
  scheduleId: string;
}): Promise<{ deleted: boolean }> {
  if (!ObjectId.isValid(params.scheduleId)) {
    throw new Error("Invalid scheduled post ID.");
  }

  const { scheduledPosts } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const schedId = new ObjectId(params.scheduleId);

  const existing = await scheduledPosts.findOne({
    _id: schedId,
    workspaceId: wsId,
  });
  if (!existing) {
    throw new Error("Scheduled post not found in this workspace.");
  }
  if (existing.status === "publishing") {
    throw new Error("Cannot delete a scheduled post while it is currently publishing.");
  }

  const res = await scheduledPosts.deleteOne({ _id: schedId, workspaceId: wsId });
  return { deleted: res.deletedCount > 0 };
}

async function runScheduledPublishJob(
  claimed: ScheduledPostDoc,
  targetConnectionIdsOverride?: string[]
): Promise<ScheduledPostDoc> {
  const { scheduledPosts } = await getCollections();
  const targetConns =
    targetConnectionIdsOverride && targetConnectionIdsOverride.length > 0
      ? targetConnectionIdsOverride
      : claimed.selectedConnectionIds;

  try {
    const { batch } = await executeMultiPlatformPublish({
      workspaceId: claimed.workspaceId.toHexString(),
      userId: claimed.userId.toHexString(),
      idempotencyKey: `sched-${claimed._id!.toHexString()}-v${claimed.attemptCount}`,
      content: claimed.content,
      selectedConnectionIds: targetConns,
      mediaAssetIds: (claimed.mediaItems || []).map((m) => m.assetId),
      requestOrigin: claimed.requestOrigin,
    });

    const failedRecs = batch.records.filter((r) => r.status === "failed");
    const finalStatus: ScheduledPostStatus =
      batch.status === "succeeded"
        ? "published"
        : batch.status === "partial"
        ? "partial"
        : "failed";

    const errMsg =
      failedRecs.length > 0
        ? failedRecs
            .map((r) => `${r.accountName}: ${r.errorMessage || "Publish failed"}`)
            .join(" | ")
        : null;

    const now = new Date();
    const updated = await scheduledPosts.findOneAndUpdate(
      { _id: claimed._id, workspaceId: claimed.workspaceId },
      {
        $set: {
          status: finalStatus,
          publishBatchId: new ObjectId(batch.id),
          lastError: errMsg,
          publishedAt: finalStatus === "published" ? now : null,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    return updated || { ...claimed, status: finalStatus, lastError: errMsg };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Scheduled publishing failed.";
    const now = new Date();
    const updated = await scheduledPosts.findOneAndUpdate(
      { _id: claimed._id, workspaceId: claimed.workspaceId },
      {
        $set: {
          status: "failed",
          lastError: message,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    safeLog("warn", "scheduler.job.failed", {
      workspaceId: claimed.workspaceId.toHexString(),
      scheduleId: claimed._id!.toHexString(),
      message,
    });

    return updated || { ...claimed, status: "failed", lastError: message };
  }
}

export async function retryWorkspaceScheduledPost(params: {
  workspaceId: string;
  scheduleId: string;
}): Promise<HydratedScheduledPost> {
  if (!ObjectId.isValid(params.scheduleId)) {
    throw new Error("Invalid scheduled post ID.");
  }

  const { scheduledPosts, publishRecords } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const schedId = new ObjectId(params.scheduleId);

  const existing = await scheduledPosts.findOne({
    _id: schedId,
    workspaceId: wsId,
  });
  if (!existing) {
    throw new Error("Scheduled post not found in this workspace.");
  }
  if (existing.status === "published" || existing.status === "publishing") {
    throw new Error(
      `Scheduled post is already ${existing.status}.`
    );
  }

  // If partially published earlier, retry only the failed target accounts so published ones aren't duplicated
  let targetConnIds = existing.selectedConnectionIds;
  if (existing.status === "partial" && existing.publishBatchId) {
    const prevRecords = await publishRecords
      .find({ workspaceId: wsId, batchId: existing.publishBatchId })
      .toArray();
    const failedIds = prevRecords
      .filter((r) => r.status !== "published")
      .map((r) => r.connectionId.toHexString());
    if (failedIds.length > 0) {
      targetConnIds = failedIds;
    }
  }

  const now = new Date();
  const claimed = await scheduledPosts.findOneAndUpdate(
    {
      _id: schedId,
      workspaceId: wsId,
      status: { $in: ["failed", "partial", "scheduled"] },
    },
    {
      $set: { status: "publishing", updatedAt: now },
      $inc: { attemptCount: 1 },
    },
    { returnDocument: "after" }
  );

  if (!claimed) {
    throw new Error("Could not claim scheduled post for retry.");
  }

  const finalDoc = await runScheduledPublishJob(claimed, targetConnIds);
  const [hydrated] = await hydrateScheduledPosts(wsId, [finalDoc]);
  return hydrated;
}

const globalForScheduler = globalThis as unknown as {
  __adstudioxSchedulerRunning?: boolean;
  __adstudioxSchedulerTimer?: ReturnType<typeof setInterval>;
};

/**
 * Atomically claims and publishes all due scheduled posts whose scheduledForUtc <= now.
 */
export async function processDueScheduledPosts(options?: {
  workspaceId?: string;
}): Promise<{ processed: number; succeeded: number; failed: number }> {
  if (!isMongoConfigured()) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }
  if (globalForScheduler.__adstudioxSchedulerRunning) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  globalForScheduler.__adstudioxSchedulerRunning = true;
  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  try {
    const { scheduledPosts } = await getCollections();
    const now = new Date();

    // Mark stale in-flight publishing jobs older than 10 minutes as failed so retries remain safe
    const staleCutoff = new Date(now.getTime() - 10 * 60 * 1000);
    await scheduledPosts.updateMany(
      {
        status: "publishing",
        updatedAt: { $lte: staleCutoff },
      },
      {
        $set: {
          status: "failed",
          lastError:
            "Scheduled publish timed out before completion. Use Retry to resume safely.",
          updatedAt: now,
        },
      }
    );

    const dueQuery: Record<string, unknown> = {
      status: "scheduled",
      scheduledForUtc: { $lte: now },
    };
    if (options?.workspaceId && ObjectId.isValid(options.workspaceId)) {
      dueQuery.workspaceId = new ObjectId(options.workspaceId);
    }

    const candidates = await scheduledPosts
      .find(dueQuery)
      .sort({ scheduledForUtc: 1 })
      .limit(10)
      .toArray();

    for (const candidate of candidates) {
      const claimed = await scheduledPosts.findOneAndUpdate(
        {
          _id: candidate._id,
          status: "scheduled",
          scheduledForUtc: { $lte: now },
        },
        {
          $set: { status: "publishing", updatedAt: now },
          $inc: { attemptCount: 1 },
        },
        { returnDocument: "after" }
      );

      if (!claimed) continue; // Claimed concurrently by another worker

      processed += 1;
      const result = await runScheduledPublishJob(claimed);
      if (result.status === "published") {
        succeeded += 1;
      } else {
        failed += 1;
      }
    }

    return { processed, succeeded, failed };
  } finally {
    globalForScheduler.__adstudioxSchedulerRunning = false;
  }
}

/**
 * Ensures the singleton 15-second background scheduler worker is running in Node.js runtime.
 */
export function ensureBackgroundSchedulerStarted(): void {
  if (typeof window !== "undefined") return;
  if (globalForScheduler.__adstudioxSchedulerTimer) return;
  if (!isMongoConfigured()) return;

  const timer = setInterval(() => {
    processDueScheduledPosts().catch((err) => {
      safeLog("warn", "scheduler.interval.error", {
        message: err instanceof Error ? err.message : "unknown",
      });
    });
  }, 15_000);

  if (typeof timer.unref === "function") {
    timer.unref();
  }

  globalForScheduler.__adstudioxSchedulerTimer = timer;
}

