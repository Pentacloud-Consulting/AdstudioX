import type { Collection, Db } from "mongodb";
import { getPlatformDb } from "@/Backend/DB/mongodb";
import type { NotificationKind } from "./types";

/**
 * Notification data lives in AdStudioX's own database (getPlatformDb).
 * Only events that nothing else records are stored here: LinkedIn activity,
 * reactions, and posts made directly on a platform. Comments, messages, publish
 * results and approvals are read from the collections that already hold them.
 *
 * LinkedIn events hold counts and a short preview of the Page's own post. They
 * never hold a commenter's name or comment text.
 */
export type SyncedPlatform = "facebook" | "instagram" | "linkedin";
export type SyncChannel = "meta" | "linkedin";

export interface NotificationEventDoc {
  /** `${workspaceId}:${platform}:...` so the same event is never stored twice. */
  _id: string;
  workspaceId: string;
  platform: SyncedPlatform;
  kind: NotificationKind;
  title: string;
  detail: string;
  accountId: string;
  accountName: string;
  postId: string;
  occurredAt: Date;
  createdAt: Date;
}

/** Last known counts for a post, used to work out what is new. */
export interface NotificationPostStateDoc {
  _id: string;
  workspaceId: string;
  reactionCount: number;
  commentCount: number;
  updatedAt: Date;
}

/** First and latest check of one Page or account. */
export interface NotificationAccountStateDoc {
  _id: string;
  workspaceId: string;
  firstSyncedAt: Date;
  lastSyncedAt: Date;
}

export interface NotificationSyncStateDoc {
  _id: string;
  startedAt: Date;
  finishedAt?: Date | null;
  notices?: Partial<Record<SyncedPlatform, string>>;
}

export interface NotificationReadDoc {
  _id: string;
  readAllBefore: Date | null;
  readIds: string[];
  updatedAt: Date;
}

export interface NotificationCollections {
  events: Collection<NotificationEventDoc>;
  posts: Collection<NotificationPostStateDoc>;
  accounts: Collection<NotificationAccountStateDoc>;
  syncs: Collection<NotificationSyncStateDoc>;
  reads: Collection<NotificationReadDoc>;
}

const EVENT_TTL_SECONDS = 90 * 24 * 60 * 60;
const MAX_READ_IDS = 1000;

let indexesReadyForDb: string | null = null;

async function ensureIndexes(db: Db): Promise<void> {
  if (indexesReadyForDb === db.databaseName) return;
  await Promise.all([
    db
      .collection("notification_events")
      .createIndex({ workspaceId: 1, occurredAt: -1 }),
    db
      .collection("notification_events")
      .createIndex({ createdAt: 1 }, { expireAfterSeconds: EVENT_TTL_SECONDS }),
    db
      .collection("notification_posts")
      .createIndex({ updatedAt: 1 }, { expireAfterSeconds: EVENT_TTL_SECONDS }),
  ]);
  indexesReadyForDb = db.databaseName;
}

export async function getNotificationCollections(): Promise<NotificationCollections> {
  const db = await getPlatformDb();
  await ensureIndexes(db);
  return {
    events: db.collection<NotificationEventDoc>("notification_events"),
    posts: db.collection<NotificationPostStateDoc>("notification_posts"),
    accounts: db.collection<NotificationAccountStateDoc>("notification_accounts"),
    syncs: db.collection<NotificationSyncStateDoc>("notification_syncs"),
    reads: db.collection<NotificationReadDoc>("notification_reads"),
  };
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: unknown }).code === 11000
  );
}

/** Saves an event once. Returns false when it was already saved. */
export async function saveNotificationEvent(
  event: Omit<NotificationEventDoc, "createdAt">
): Promise<boolean> {
  const { events } = await getNotificationCollections();
  try {
    await events.insertOne({ ...event, createdAt: new Date() });
    return true;
  } catch (err) {
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

/**
 * Atomically claims the next check of a channel, so several open tabs or users
 * never call the platforms more often than `minGapMs`.
 */
export async function claimSync(
  workspaceId: string,
  channel: SyncChannel,
  minGapMs: number,
  now: Date = new Date()
): Promise<boolean> {
  const { syncs } = await getNotificationCollections();
  const _id = `${workspaceId}:${channel}`;
  const claimed = await syncs.updateOne(
    { _id, startedAt: { $lte: new Date(now.getTime() - minGapMs) } },
    { $set: { startedAt: now } }
  );
  if (claimed.matchedCount > 0) return true;
  try {
    await syncs.insertOne({ _id, startedAt: now });
    return true;
  } catch (err) {
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

export async function finishSync(
  workspaceId: string,
  channel: SyncChannel,
  notices: Partial<Record<SyncedPlatform, string>>
): Promise<void> {
  const { syncs } = await getNotificationCollections();
  await syncs.updateOne(
    { _id: `${workspaceId}:${channel}` },
    { $set: { finishedAt: new Date(), notices } }
  );
}

function readKey(workspaceId: string, userId: string): string {
  return `${workspaceId}:${userId}`;
}

export async function getReadState(
  workspaceId: string,
  userId: string
): Promise<{ readAllBefore: Date | null; readIds: Set<string> }> {
  const { reads } = await getNotificationCollections();
  const doc = await reads.findOne({ _id: readKey(workspaceId, userId) });
  return {
    readAllBefore: doc?.readAllBefore ?? null,
    readIds: new Set(doc?.readIds ?? []),
  };
}

export async function markNotificationsRead(
  workspaceId: string,
  userId: string,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  const { reads } = await getNotificationCollections();
  await reads.updateOne(
    { _id: readKey(workspaceId, userId) },
    {
      $push: { readIds: { $each: ids, $slice: -MAX_READ_IDS } },
      $set: { updatedAt: new Date() },
      $setOnInsert: { readAllBefore: null },
    },
    { upsert: true }
  );
}

export async function markAllNotificationsRead(
  workspaceId: string,
  userId: string
): Promise<void> {
  const { reads } = await getNotificationCollections();
  const now = new Date();
  await reads.updateOne(
    { _id: readKey(workspaceId, userId) },
    { $set: { readAllBefore: now, readIds: [], updatedAt: now } },
    { upsert: true }
  );
}
