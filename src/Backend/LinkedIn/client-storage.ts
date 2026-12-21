import crypto from "crypto";
import type { Db } from "mongodb";
import {
  getPlatformDb as getDb,
  isPlatformMongoConfigured as isMongoConfigured,
} from "@/Backend/DB/mongodb";
import { safeLog } from "@/Backend/Security/logger";
import {
  StorageError,
  storageRouter,
  type PayloadKind,
  type WriteResult,
} from "@/Backend/Storage/core";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

/**
 * The storage screens save a customer's storage connection under the signed-in
 * user's storage org id (a slug of their company or email), not under the
 * workspace id. Writes must use the same key, or the connection is never found.
 * Falls back to the workspace id when there is no signed-in request (e.g. tests).
 */
export async function resolveClientStorageKey(
  workspaceId: string
): Promise<string> {
  try {
    const org = await getAuthenticatedStorageOrg();
    if (org?.orgId) return org.orgId;
  } catch {
    // No request scope (cookies unavailable): use the workspace id.
  }
  return workspaceId;
}

export const SNAPSHOT_THROTTLE_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface ClientStorageWriteOutcome {
  ok: boolean;
  skipped?: boolean;
  throttled?: boolean;
  errorCode?: string;
  writeResult?: WriteResult;
}

const globalForThrottle = globalThis as unknown as {
  __adstudioxLinkedInThrottleIndexesReadyForDb?: string;
};

async function ensureThrottleIndexes(db: Db): Promise<void> {
  if (
    globalForThrottle.__adstudioxLinkedInThrottleIndexesReadyForDb ===
    db.databaseName
  ) {
    return;
  }
  const col = db.collection("linkedin_snapshot_throttle");
  await Promise.all([
    col.createIndex({ snapshotKey: 1 }, { unique: true }),
    col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  globalForThrottle.__adstudioxLinkedInThrottleIndexesReadyForDb =
    db.databaseName;
}

/**
 * Multi-instance atomic 1-hour throttle backed by a TTL collection in MongoDB.
 * Returns true if this caller claimed the write window, false if throttled.
 */
async function claimSnapshotThrottle(
  snapshotKey: string,
  now: Date = new Date()
): Promise<boolean> {
  if (!isMongoConfigured()) {
    return true;
  }

  try {
    const db = await getDb();
    await ensureThrottleIndexes(db);
    const col = db.collection<{
      snapshotKey: string;
      expiresAt: Date;
      createdAt: Date;
    }>("linkedin_snapshot_throttle");

    const nextExpiresAt = new Date(now.getTime() + SNAPSHOT_THROTTLE_TTL_MS);

    // 1. Atomically renew an expired throttle record if Mongo TTL reaper hasn't removed it yet.
    const renewed = await col.findOneAndUpdate(
      { snapshotKey, expiresAt: { $lte: now } },
      { $set: { expiresAt: nextExpiresAt } },
      { returnDocument: "before" }
    );
    if (renewed) {
      return true;
    }

    // 2. Otherwise try to insert a fresh throttle record; E11000 means another request holds it.
    await col.insertOne({
      snapshotKey,
      expiresAt: nextExpiresAt,
      createdAt: now,
    });
    return true;
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return false;
    }
    // Fail open on throttle DB errors so best-effort storage still behaves gracefully.
    return true;
  }
}

async function safeWriteToClientStorage(params: {
  workspaceId: string;
  kind: PayloadKind;
  recordId?: string;
  throttleKey?: string;
  payload: Record<string, unknown>;
}): Promise<ClientStorageWriteOutcome> {
  if (params.throttleKey) {
    const allowed = await claimSnapshotThrottle(params.throttleKey);
    if (!allowed) {
      return { ok: true, skipped: true, throttled: true };
    }
  }

  const timestamp = new Date().toISOString();
  try {
    const storageKey = await resolveClientStorageKey(params.workspaceId);
    const writeResult = await storageRouter.write(
      storageKey,
      params.kind,
      params.payload,
      {
        id: params.recordId || crypto.randomUUID(),
        timestamp,
      }
    );
    return { ok: true, writeResult };
  } catch (err) {
    const errorCode =
      err instanceof StorageError
        ? err.code
        : err instanceof Error
          ? err.name
          : "WRITE_FAILED";
    safeLog("warn", "linkedin.client_storage.write_failed", {
      workspaceId: params.workspaceId,
      kind: params.kind,
      errorCode,
    });
    return {
      ok: false,
      skipped: true,
      errorCode,
    };
  }
}

export interface PersistLinkedInPostParams {
  workspaceId: string;
  userId: string;
  postUrn: string;
  organizationId?: string;
  authorUrn?: string;
  commentary: string;
  asDraft: boolean;
  mediaType?: "text" | "image" | "article" | "poll" | "reshare";
  mediaRefs?: string[];
  status?: "draft" | "published" | "scheduled";
}

/**
 * Best-effort persistence of a LinkedIn Page or Member post into client storage (`draft` kind).
 */
export async function persistLinkedInPostToClientStorage(
  params: PersistLinkedInPostParams
): Promise<ClientStorageWriteOutcome> {
  const now = new Date().toISOString();
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "draft",
    payload: {
      platform: "linkedin",
      recordType: "post",
      postUrn: params.postUrn,
      organizationId: params.organizationId ?? null,
      authorUrn: params.authorUrn ?? null,
      commentary: params.commentary,
      asDraft: params.asDraft,
      status: params.status ?? (params.asDraft ? "draft" : "published"),
      mediaType: params.mediaType ?? "text",
      mediaRefs: params.mediaRefs ?? [],
      publishedByUserId: params.userId,
      event: "created",
      createdAt: now,
      updatedAt: now,
    },
  });
}

export type LinkedInPostChangeEvent = "published" | "edited" | "deleted";

export interface PersistLinkedInPostChangeParams {
  workspaceId: string;
  userId: string;
  postUrn: string;
  organizationId?: string;
  authorUrn?: string;
  event: LinkedInPostChangeEvent;
  /** New text when the post was edited; null when unchanged. */
  commentary?: string | null;
}

/**
* Client storage only appends records (MongoDB inserts, files in S3/GCS/Drive),
* so a later change to a post is saved as a NEW record for the same postUrn.
* The newest record (by updatedAt) is the post's current state.
*/
export async function persistLinkedInPostChangeToClientStorage(
  params: PersistLinkedInPostChangeParams
): Promise<ClientStorageWriteOutcome> {
  const now = new Date().toISOString();
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "draft",
    payload: {
      platform: "linkedin",
      recordType: "post",
      postUrn: params.postUrn,
      organizationId: params.organizationId ?? null,
      authorUrn: params.authorUrn ?? null,
      commentary: params.commentary ?? null,
      // An edit keeps the post's state (draft or published), so it sets no status.
      status:
        params.event === "deleted"
          ? "deleted"
          : params.event === "published"
            ? "published"
            : null,
      event: params.event,
      changedByUserId: params.userId,
      updatedAt: now,
    },
  });
}

export interface PersistLinkedInPageAnalyticsParams {
  workspaceId: string;
  userId: string;
  organizationId: string;
  days: number;
  totals: Record<string, unknown>;
  daily?: Array<Record<string, unknown>>;
}

/**
 * Best-effort persistence of a LinkedIn Page analytics snapshot into client storage (`report` kind).
 * Throttled to at most once per hour per (workspaceId, organizationId, days).
 */
export async function persistLinkedInPageAnalyticsToClientStorage(
  params: PersistLinkedInPageAnalyticsParams
): Promise<ClientStorageWriteOutcome> {
  const fetchedAt = new Date().toISOString();
  const throttleKey = `${params.workspaceId}:page_analytics:${params.organizationId}:${params.days}d`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "report",
    throttleKey,
    payload: {
      platform: "linkedin",
      recordType: "page_analytics",
      organizationId: params.organizationId,
      range: `${params.days}d`,
      metrics: params.totals,
      daily: params.daily ?? [],
      requestedByUserId: params.userId,
      fetchedAt,
    },
  });
}

export interface PersistLinkedInPostAnalyticsParams {
  workspaceId: string;
  userId: string;
  organizationId: string;
  postUrn: string;
  metrics: Record<string, unknown>;
}

/**
 * Best-effort persistence of a LinkedIn single-post analytics snapshot (`report` kind).
 * Throttled to at most once per hour per (workspaceId, organizationId, postUrn).
 */
export async function persistLinkedInPostAnalyticsToClientStorage(
  params: PersistLinkedInPostAnalyticsParams
): Promise<ClientStorageWriteOutcome> {
  const fetchedAt = new Date().toISOString();
  const throttleKey = `${params.workspaceId}:post_analytics:${params.organizationId}:${params.postUrn}`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "report",
    throttleKey,
    payload: {
      platform: "linkedin",
      recordType: "post_analytics",
      organizationId: params.organizationId,
      postUrn: params.postUrn,
      metrics: params.metrics,
      requestedByUserId: params.userId,
      fetchedAt,
    },
  });
}

export interface PersistLinkedInAdsReportParams {
  workspaceId: string;
  userId?: string;
  adAccountId: string | number;
  days: 7 | 30 | 90;
  metrics: {
    impressions: number;
    clicks: number;
    spend: number;
    currency: string | null;
  };
  daily?: Array<{
    date: string;
    impressions: number;
    clicks: number;
    spend: number;
  }>;
}

/**
 * Best-effort persistence of a LinkedIn Ads report snapshot into client storage (`report` kind).
 * Throttled to at most once per hour per (workspaceId, adAccountId, days).
 */
export async function persistLinkedInAdsReportToClientStorage(
  params: PersistLinkedInAdsReportParams
): Promise<ClientStorageWriteOutcome> {
  const fetchedAt = new Date().toISOString();
  const throttleKey = `${params.workspaceId}:ads_report:${String(params.adAccountId)}:${params.days}d`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "report",
    throttleKey,
    payload: {
      platform: "linkedin",
      recordType: "ads_report",
      adAccountId: String(params.adAccountId),
      range: `${params.days}d`,
      metrics: params.metrics,
      daily: params.daily ?? [],
      requestedByUserId: params.userId ?? null,
      fetchedAt,
    },
  });
}

export interface PersistLinkedInEngagementCountsParams {
  workspaceId: string;
  organizationId: string;
  postUrn: string;
  likeCount: number;
  commentCount: number;
}

/**
 * Best-effort persistence of aggregate post engagement counts (`sentiment` kind).
 * Stores counts only — never raw comment text or commenter names.
 * Throttled to at most once per hour per (workspaceId, organizationId, postUrn).
 */
export async function persistLinkedInEngagementCountsToClientStorage(
  params: PersistLinkedInEngagementCountsParams
): Promise<ClientStorageWriteOutcome> {
  const fetchedAt = new Date().toISOString();
  const throttleKey = `${params.workspaceId}:post_engagement_counts:${params.organizationId}:${params.postUrn}`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "sentiment",
    throttleKey,
    payload: {
      platform: "linkedin",
      recordType: "post_engagement_counts",
      organizationId: params.organizationId,
      postUrn: params.postUrn,
      likeCount: params.likeCount,
      commentCount: params.commentCount,
      fetchedAt,
    },
  });
}

export interface PersistLinkedInSentimentSummaryParams {
  workspaceId: string;
  organizationId: string;
  postUrn: string;
  days: 7 | 30 | 90;
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  commentScore: number;
  reactionCounts: Record<string, number>;
  totalReactions: number;
  overallMood: string;
}

/**
 * Best-effort persistence of aggregated post sentiment & reaction summary (`sentiment` kind).
 * Stores ONLY aggregated counts and mood — never raw comment text or commenter names.
 * Throttled to at most once per hour per (workspaceId, postUrn, window).
 */
export async function persistLinkedInSentimentSummaryToClientStorage(
  params: PersistLinkedInSentimentSummaryParams
): Promise<ClientStorageWriteOutcome> {
  const createdAt = new Date().toISOString();
  const window = `${params.days}d`;
  const throttleKey = `${params.workspaceId}:linkedin_sentiment_summary:${params.postUrn}:${window}`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "sentiment",
    throttleKey,
    payload: {
      platform: "linkedin",
      type: "linkedin_sentiment_summary",
      workspaceId: params.workspaceId,
      organizationId: params.organizationId,
      postUrn: params.postUrn,
      window,
      positive: params.positive,
      neutral: params.neutral,
      negative: params.negative,
      total: params.total,
      commentScore: params.commentScore,
      reactionCounts: params.reactionCounts,
      totalReactions: params.totalReactions,
      overallMood: params.overallMood,
      createdAt,
    },
  });
}

export interface PersistLinkedInPageSentimentSummaryParams {
  workspaceId: string;
  organizationId: string;
  days: 7 | 30 | 90;
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  commentScore: number;
  reactionCounts: Record<string, number>;
  totalReactions: number;
  overallMood: string;
  postsInWindow: number;
  postsAnalyzed: number;
  partial: boolean;
  posts: Array<{
    postUrn: string;
    positive: number;
    neutral: number;
    negative: number;
    total: number;
    totalReactions: number;
    overallMood: string;
  }>;
}

/**
 * Best-effort persistence of a Company Page sentiment summary (`sentiment` kind).
 * Stores ONLY aggregated counts per Page and per post URN — never comment text,
 * commenter names, or post text. Throttled to once per hour per (workspaceId, organizationId, window).
 */
export async function persistLinkedInPageSentimentSummaryToClientStorage(
  params: PersistLinkedInPageSentimentSummaryParams
): Promise<ClientStorageWriteOutcome> {
  const createdAt = new Date().toISOString();
  const window = `${params.days}d`;
  const throttleKey = `${params.workspaceId}:linkedin_page_sentiment_summary:${params.organizationId}:${window}`;
  return safeWriteToClientStorage({
    workspaceId: params.workspaceId,
    kind: "sentiment",
    throttleKey,
    payload: {
      platform: "linkedin",
      type: "linkedin_page_sentiment_summary",
      workspaceId: params.workspaceId,
      organizationId: params.organizationId,
      window,
      positive: params.positive,
      neutral: params.neutral,
      negative: params.negative,
      total: params.total,
      commentScore: params.commentScore,
      reactionCounts: params.reactionCounts,
      totalReactions: params.totalReactions,
      overallMood: params.overallMood,
      postsInWindow: params.postsInWindow,
      postsAnalyzed: params.postsAnalyzed,
      partial: params.partial,
      posts: params.posts.map((p) => ({
        postUrn: p.postUrn,
        positive: p.positive,
        neutral: p.neutral,
        negative: p.negative,
        total: p.total,
        totalReactions: p.totalReactions,
        overallMood: p.overallMood,
      })),
      createdAt,
    },
  });
}
