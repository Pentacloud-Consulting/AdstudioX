import crypto from "crypto";
import type { Db } from "mongodb";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import { decryptSecret, encryptSecret } from "@/Backend/Security/crypto";
import type {
  CrmAppConfigDoc,
  CrmConnectionDoc,
  CrmConnectionStatus,
  CrmOAuthStateRecord,
  CrmProvider,
  CrmSyncHistoryRecord,
} from "./crm.types";

const APP_CONFIGS_COL = "crm_app_configs";
const CONNECTIONS_COL = "crm_connections";
const OAUTH_STATES_COL = "crm_oauth_states";
const SYNC_HISTORY_COL = "crm_sync_history";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const globalForCrmIndexes = globalThis as unknown as {
  __adstudioxCrmIndexesReadyForDb?: string;
};

async function ensureCrmIndexes(db: Db): Promise<void> {
  if (globalForCrmIndexes.__adstudioxCrmIndexesReadyForDb === db.databaseName) {
    return;
  }
  await Promise.all([
    db
      .collection(APP_CONFIGS_COL)
      .createIndex({ workspaceId: 1, provider: 1 }, { unique: true }),
    db
      .collection(CONNECTIONS_COL)
      .createIndex({ workspaceId: 1, provider: 1 }, { unique: true }),
    db
      .collection(OAUTH_STATES_COL)
      .createIndex({ stateHash: 1 }, { unique: true }),
    db
      .collection(OAUTH_STATES_COL)
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection(SYNC_HISTORY_COL)
      .createIndex({ workspaceId: 1, syncedAt: -1 }),
  ]);
  globalForCrmIndexes.__adstudioxCrmIndexesReadyForDb = db.databaseName;
}

function hashState(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

export async function createCrmOAuthState(params: {
  workspaceId: string;
  userId: string;
  provider: CrmProvider;
  redirectUri: string;
  region?: string;
}): Promise<string> {
  const rawState = crypto.randomBytes(32).toString("base64url");
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const now = new Date();
  await db.collection<CrmOAuthStateRecord>(OAUTH_STATES_COL).insertOne({
    stateHash: hashState(rawState),
    workspaceId: params.workspaceId,
    userId: params.userId,
    provider: params.provider,
    redirectUri: params.redirectUri,
    region: params.region,
    expiresAt: new Date(now.getTime() + OAUTH_STATE_TTL_MS),
    createdAt: now,
  });
  return rawState;
}

export async function consumeCrmOAuthState(
  rawState: string
): Promise<CrmOAuthStateRecord | null> {
  if (!rawState || !isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const doc = await db
    .collection<CrmOAuthStateRecord>(OAUTH_STATES_COL)
    .findOneAndDelete({
      stateHash: hashState(rawState),
      expiresAt: { $gt: new Date() },
    });
  return doc ?? null;
}

export async function upsertCrmConnection(params: {
  workspaceId: string;
  provider: CrmProvider;
  accessToken: string;
  refreshToken?: string | null;
  accessTokenExpiresAt?: Date | null;
  accountLabel?: string | null;
  apiBaseUrl?: string | null;
  region?: string | null;
  connectedByUserId: string;
  status?: CrmConnectionStatus;
}): Promise<void> {
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const now = new Date();
  await db.collection<CrmConnectionDoc>(CONNECTIONS_COL).updateOne(
    { workspaceId: params.workspaceId, provider: params.provider },
    {
      $set: {
        status: params.status ?? "connected",
        encryptedAccessToken: encryptSecret(params.accessToken),
        encryptedRefreshToken: params.refreshToken
          ? encryptSecret(params.refreshToken)
          : null,
        accessTokenExpiresAt: params.accessTokenExpiresAt ?? null,
        accountLabel: params.accountLabel ?? null,
        apiBaseUrl: params.apiBaseUrl ?? null,
        region: params.region ?? null,
        connectedByUserId: params.connectedByUserId,
        lastError: null,
        updatedAt: now,
      },
      $setOnInsert: {
        workspaceId: params.workspaceId,
        provider: params.provider,
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function getCrmConnection(
  workspaceId: string,
  provider: CrmProvider
): Promise<CrmConnectionDoc | null> {
  if (!isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  return db
    .collection<CrmConnectionDoc>(CONNECTIONS_COL)
    .findOne({ workspaceId, provider });
}

export async function listCrmConnections(
  workspaceId: string
): Promise<CrmConnectionDoc[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  return db
    .collection<CrmConnectionDoc>(CONNECTIONS_COL)
    .find({ workspaceId })
    .toArray();
}

export async function deleteCrmConnection(
  workspaceId: string,
  provider: CrmProvider
): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const res = await db
    .collection<CrmConnectionDoc>(CONNECTIONS_COL)
    .deleteOne({ workspaceId, provider });
  await db
    .collection<CrmOAuthStateRecord>(OAUTH_STATES_COL)
    .deleteMany({ workspaceId, provider });
  return res.deletedCount > 0;
}

export async function upsertCrmAppConfig(params: {
  workspaceId: string;
  provider: CrmProvider;
  clientId: string;
  clientSecret?: string;
  region?: string | null;
  userId: string;
}): Promise<{ clientId: string; region: string | null }> {
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const now = new Date();
  const cleanClientId = params.clientId.trim();
  const existing = await db
    .collection<CrmAppConfigDoc>(APP_CONFIGS_COL)
    .findOne({ workspaceId: params.workspaceId, provider: params.provider });

  const trimmedSecret = params.clientSecret?.trim();
  if (!cleanClientId) {
    throw new Error("Client ID is required.");
  }
  if (!trimmedSecret && !existing?.encryptedClientSecret) {
    throw new Error("Client Secret is required.");
  }

  const encryptedClientSecret = trimmedSecret
    ? encryptSecret(trimmedSecret)
    : existing!.encryptedClientSecret;

  const normalizedRegion =
    params.provider === "zoho"
      ? (params.region || existing?.region || "in").toLowerCase()
      : null;

  await db.collection<CrmAppConfigDoc>(APP_CONFIGS_COL).updateOne(
    { workspaceId: params.workspaceId, provider: params.provider },
    {
      $set: {
        clientId: cleanClientId,
        encryptedClientSecret,
        region: normalizedRegion,
        updatedByUserId: params.userId,
        updatedAt: now,
      },
      $setOnInsert: {
        workspaceId: params.workspaceId,
        provider: params.provider,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return { clientId: cleanClientId, region: normalizedRegion };
}

export async function getCrmAppConfig(
  workspaceId: string,
  provider: CrmProvider
): Promise<CrmAppConfigDoc | null> {
  if (!isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  return db
    .collection<CrmAppConfigDoc>(APP_CONFIGS_COL)
    .findOne({ workspaceId, provider });
}

export async function listCrmAppConfigs(
  workspaceId: string
): Promise<CrmAppConfigDoc[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  return db
    .collection<CrmAppConfigDoc>(APP_CONFIGS_COL)
    .find({ workspaceId })
    .toArray();
}

export async function deleteCrmAppConfig(
  workspaceId: string,
  provider: CrmProvider
): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const res = await db
    .collection<CrmAppConfigDoc>(APP_CONFIGS_COL)
    .deleteOne({ workspaceId, provider });
  return res.deletedCount > 0;
}

export function maskCrmClientId(clientId?: string | null): string | null {
  const clean = clientId?.trim();
  if (!clean) return null;
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

export function decryptCrmToken(encrypted: string): string {
  return decryptSecret(encrypted);
}

/**
 * Stores zero-retention metadata for a completed CRM audience sync.
 * Caller must pass counts and identifiers only — never emails or hashes.
 */
export async function recordCrmSyncHistory(
  record: Omit<CrmSyncHistoryRecord, "id">
): Promise<CrmSyncHistoryRecord> {
  const id = crypto.randomUUID();
  const full: CrmSyncHistoryRecord = { id, ...record };
  if (!isPlatformMongoConfigured()) return full;
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  await db.collection<CrmSyncHistoryRecord>(SYNC_HISTORY_COL).insertOne(full);
  return full;
}

export async function listCrmSyncHistory(
  workspaceId: string,
  limit = 20
): Promise<CrmSyncHistoryRecord[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  await ensureCrmIndexes(db);
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 50);
  const docs = await db
    .collection<CrmSyncHistoryRecord>(SYNC_HISTORY_COL)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ syncedAt: -1 })
    .limit(safeLimit)
    .toArray();
  return docs;
}

