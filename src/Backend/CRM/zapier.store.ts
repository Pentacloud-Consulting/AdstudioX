import crypto from "crypto";
import type { Db } from "mongodb";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import { CrmServiceError, type CrmSyncDestination } from "./crm.types";

const KEYS_COL = "crm_zapier_keys";
const AUDIENCES_COL = "crm_zapier_audiences";
const KEY_PREFIX = "zpk_";

interface ZapierKeyDoc {
  workspaceId: string;
  keyHash: string;
  last4: string;
  createdByUserId: string;
  createdAt: Date;
  lastUsedAt: Date | null;
}

/** Stores only IDs (never emails or hashes) so repeated Zap runs append to one audience. */
interface ZapierAudienceMapDoc {
  workspaceId: string;
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
  remoteAudienceId: string;
  createdAt: Date;
}

export interface ZapierKeyStatus {
  configured: boolean;
  last4: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
}

const globalForZapier = globalThis as unknown as {
  __adstudioxZapierIndexesReadyForDb?: string;
};

async function ensureIndexes(db: Db): Promise<void> {
  if (globalForZapier.__adstudioxZapierIndexesReadyForDb === db.databaseName) {
    return;
  }
  await Promise.all([
    db.collection(KEYS_COL).createIndex({ workspaceId: 1 }, { unique: true }),
    db.collection(KEYS_COL).createIndex({ keyHash: 1 }, { unique: true }),
    db.collection(AUDIENCES_COL).createIndex(
      { workspaceId: 1, destination: 1, adAccountId: 1, audienceName: 1 },
      { unique: true }
    ),
  ]);
  globalForZapier.__adstudioxZapierIndexesReadyForDb = db.databaseName;
}

function hashKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

async function requireDb(): Promise<Db> {
  if (!isPlatformMongoConfigured()) {
    throw new CrmServiceError(
      503,
      "not_configured",
      "Platform database is not configured."
    );
  }
  const db = await getPlatformDb();
  await ensureIndexes(db);
  return db;
}

/**
 * Creates (or rotates) the workspace's Zapier webhook key. The raw key is
 * returned exactly once; only its SHA-256 hash is stored.
 */
export async function createZapierKey(params: {
  workspaceId: string;
  userId: string;
}): Promise<{ rawKey: string; status: ZapierKeyStatus }> {
  const db = await requireDb();
  const rawKey = `${KEY_PREFIX}${crypto.randomBytes(32).toString("base64url")}`;
  const now = new Date();
  await db.collection<ZapierKeyDoc>(KEYS_COL).updateOne(
    { workspaceId: params.workspaceId },
    {
      $set: {
        keyHash: hashKey(rawKey),
        last4: rawKey.slice(-4),
        createdByUserId: params.userId,
        createdAt: now,
        lastUsedAt: null,
      },
      $setOnInsert: { workspaceId: params.workspaceId },
    },
    { upsert: true }
  );
  return {
    rawKey,
    status: {
      configured: true,
      last4: rawKey.slice(-4),
      createdAt: now.toISOString(),
      lastUsedAt: null,
    },
  };
}

export async function getZapierKeyStatus(
  workspaceId: string
): Promise<ZapierKeyStatus> {
  if (!isPlatformMongoConfigured()) {
    return { configured: false, last4: null, createdAt: null, lastUsedAt: null };
  }
  const db = await requireDb();
  const doc = await db
    .collection<ZapierKeyDoc>(KEYS_COL)
    .findOne({ workspaceId });
  if (!doc) {
    return { configured: false, last4: null, createdAt: null, lastUsedAt: null };
  }
  return {
    configured: true,
    last4: doc.last4,
    createdAt: doc.createdAt.toISOString(),
    lastUsedAt: doc.lastUsedAt ? doc.lastUsedAt.toISOString() : null,
  };
}

export async function revokeZapierKey(workspaceId: string): Promise<boolean> {
  const db = await requireDb();
  const res = await db
    .collection<ZapierKeyDoc>(KEYS_COL)
    .deleteOne({ workspaceId });
  return res.deletedCount > 0;
}

/** Resolves a raw webhook key to its workspace, or null when invalid. */
export async function resolveWorkspaceFromZapierKey(
  rawKey: string
): Promise<string | null> {
  const trimmed = rawKey.trim();
  if (!trimmed.startsWith(KEY_PREFIX) || trimmed.length > 200) return null;
  if (!isPlatformMongoConfigured()) return null;
  const db = await requireDb();
  const doc = await db
    .collection<ZapierKeyDoc>(KEYS_COL)
    .findOneAndUpdate(
      { keyHash: hashKey(trimmed) },
      { $set: { lastUsedAt: new Date() } },
      { returnDocument: "after" }
    );
  return doc ? doc.workspaceId : null;
}

export async function getMappedZapierAudience(params: {
  workspaceId: string;
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
}): Promise<string | null> {
  const db = await requireDb();
  const doc = await db.collection<ZapierAudienceMapDoc>(AUDIENCES_COL).findOne({
    workspaceId: params.workspaceId,
    destination: params.destination,
    adAccountId: params.adAccountId,
    audienceName: params.audienceName,
  });
  return doc?.remoteAudienceId ?? null;
}

export async function saveMappedZapierAudience(params: {
  workspaceId: string;
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
  remoteAudienceId: string;
}): Promise<void> {
  const db = await requireDb();
  await db.collection<ZapierAudienceMapDoc>(AUDIENCES_COL).updateOne(
    {
      workspaceId: params.workspaceId,
      destination: params.destination,
      adAccountId: params.adAccountId,
      audienceName: params.audienceName,
    },
    {
      $set: { remoteAudienceId: params.remoteAudienceId },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true }
  );
}

/** Small in-memory per-key limiter (60 requests / minute) to protect ad APIs. */
const rateBuckets = new Map<string, { windowStart: number; count: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 60;

export function assertZapierRateLimit(workspaceId: string): void {
  const now = Date.now();
  const bucket = rateBuckets.get(workspaceId);
  if (!bucket || now - bucket.windowStart >= RATE_WINDOW_MS) {
    rateBuckets.set(workspaceId, { windowStart: now, count: 1 });
    return;
  }
  bucket.count += 1;
  if (bucket.count > RATE_MAX) {
    throw new CrmServiceError(
      429,
      "rate_limited",
      "Too many Zapier requests. Limit is 60 per minute."
    );
  }
}

