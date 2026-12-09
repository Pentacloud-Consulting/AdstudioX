import crypto from "crypto";
import { getPublicMetadata as getMongoPublicMetadata, getDecryptedCredentialsInMemory as getMongoDecrypted } from "../MongoDB/services/vault.service";
import { getAwsPublicMetadata, getDecryptedAwsCredentialsInMemory } from "../AWS/services/vault.service";
import { getGcpPublicMetadata, getDecryptedGcpCredentialsInMemory } from "../GCP/models/connector.model";
import { getDrivePublicMetadata, getDecryptedDriveRefreshTokenInMemory } from "../Google Drive/models/connector.model";
import type { StorageProvider } from "./storage.types";
import { StorageError } from "./storage.types";

const DEFAULT_VAULT_TTL_MS = 60_000;

function getSessionVaultTtlMs(): number {
  const raw = Number(process.env.SESSION_VAULT_TTL_MS);
  if (Number.isFinite(raw) && raw >= 5_000 && raw <= 300_000) {
    return raw;
  }
  return DEFAULT_VAULT_TTL_MS;
}

export type DecryptedVaultCredential =
  | {
      provider: "mongodb";
      workspaceId: string;
      fingerprint: string;
      uri: string;
      dbName: string;
    }
  | {
      provider: "s3" | "dynamodb";
      workspaceId: string;
      fingerprint: string;
      authMethod: "iam_role" | "access_keys";
      region: string;
      bucketName: string;
      tableName?: string;
      roleArn?: string;
      externalId?: string;
      accessKeyId?: string;
      secretAccessKey?: string;
    }
  | {
      provider: "gcs" | "firestore";
      workspaceId: string;
      fingerprint: string;
      authMethod: "grant_access" | "service_account_key";
      projectId: string;
      bucketName: string;
      firestoreDatabaseId?: string;
      serviceAccountJson?: string;
    }
  | {
      provider: "drive";
      workspaceId: string;
      fingerprint: string;
      refreshToken: string;
      rootFolderId: string | null;
      rootFolderName: string;
    }
  | {
      provider: "test-mongo";
      workspaceId: string;
      fingerprint: string;
      uri: string;
      dbName: string;
    };

interface VaultCacheEntry {
  credential: DecryptedVaultCredential;
  expiresAt: number;
}

const memoryVaultCache = new Map<string, VaultCacheEntry>();

function buildCacheKey(workspaceId: string, provider: StorageProvider): string {
  return `${workspaceId}::${provider}`;
}

function hashFingerprint(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, 16);
}

/**
 * Evicts cached decrypted credentials for a workspace (or specific provider).
 * Should be called on disconnect or credential rotation.
 */
export function evictSessionVault(
  workspaceId: string,
  provider?: StorageProvider
): void {
  if (provider) {
    memoryVaultCache.delete(buildCacheKey(workspaceId, provider));
    return;
  }
  const prefix = `${workspaceId}::`;
  for (const key of memoryVaultCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryVaultCache.delete(key);
    }
  }
}

export interface ActiveWorkspaceConnector {
  provider: StorageProvider;
  fingerprint: string;
}

/**
 * Resolves the active BYOS connector for a workspace by checking configured
 * connectors in priority order (most recently updated connected connector wins).
 */
export async function resolveActiveWorkspaceConnector(
  workspaceId: string
): Promise<ActiveWorkspaceConnector | null> {
  const [mongo, aws, gcp, drive] = await Promise.all([
    getMongoPublicMetadata(workspaceId).catch(() => null),
    getAwsPublicMetadata(workspaceId).catch(() => null),
    getGcpPublicMetadata(workspaceId).catch(() => null),
    getDrivePublicMetadata(workspaceId).catch(() => null),
  ]);

  const candidates: Array<{
    provider: StorageProvider;
    updatedAt: number;
    fingerprint: string;
  }> = [];

  if (mongo && mongo.status !== "disconnected") {
    candidates.push({
      provider: "mongodb",
      updatedAt: Date.parse(mongo.updatedAt) || 0,
      fingerprint: hashFingerprint(`mongodb:${mongo.updatedAt}:${mongo.dbName}`),
    });
  }

  if (aws && aws.status !== "disconnected") {
    const awsStorageType =
      (aws as { storageType?: "s3" | "dynamodb" }).storageType === "dynamodb"
        ? "dynamodb"
        : "s3";
    candidates.push({
      provider: awsStorageType,
      updatedAt: Date.parse(aws.updatedAt) || 0,
      fingerprint: hashFingerprint(
        `${awsStorageType}:${aws.updatedAt}:${aws.region}:${aws.maskedBucket}`
      ),
    });
  }

  if (gcp && gcp.status !== "disconnected") {
    const gcpStorageType =
      (gcp as { storageType?: "gcs" | "firestore" }).storageType === "firestore"
        ? "firestore"
        : "gcs";
    candidates.push({
      provider: gcpStorageType,
      updatedAt: Date.parse(gcp.updatedAt) || 0,
      fingerprint: hashFingerprint(
        `${gcpStorageType}:${gcp.updatedAt}:${gcp.maskedProject}:${gcp.maskedBucket}`
      ),
    });
  }

  if (drive && drive.status === "connected") {
    candidates.push({
      provider: "drive",
      updatedAt: Date.parse(drive.updatedAt) || 0,
      fingerprint: hashFingerprint(
        `drive:${drive.updatedAt}:${drive.rootFolderId ?? "root"}`
      ),
    });
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    provider: candidates[0].provider,
    fingerprint: candidates[0].fingerprint,
  };
}

/**
 * Loads and decrypts credentials in RAM only, caching them for a short TTL.
 * Never writes decrypted values to logs, DB, or disk.
 */
export async function getDecryptedSessionCredentials(
  workspaceId: string,
  provider: StorageProvider,
  expectedFingerprint?: string
): Promise<DecryptedVaultCredential> {
  const key = buildCacheKey(workspaceId, provider);
  const now = Date.now();
  const cached = memoryVaultCache.get(key);

  if (
    cached &&
    cached.expiresAt > now &&
    (!expectedFingerprint || cached.credential.fingerprint === expectedFingerprint)
  ) {
    return cached.credential;
  }

  let credential: DecryptedVaultCredential;

  if (provider === "test-mongo") {
    const uri =
      process.env.TEST_MONGODB_URI?.trim() ||
      process.env.MONGODB_URI?.trim() ||
      "";
    if (!uri) {
      throw new StorageError({
        code: "NO_CONNECTOR",
        provider: "test-mongo",
        message:
          "No BYOS connector configured and TEST_MONGODB_URI is not set.",
      });
    }
    const dbName =
      process.env.TEST_MONGODB_DB?.trim() || "adstudiox_test_fallback";
    credential = {
      provider: "test-mongo",
      workspaceId,
      fingerprint: hashFingerprint(`test-mongo:${dbName}`),
      uri,
      dbName,
    };
  } else if (provider === "mongodb") {
    const res = await getMongoDecrypted(workspaceId);
    credential = {
      provider: "mongodb",
      workspaceId,
      fingerprint:
        expectedFingerprint ??
        hashFingerprint(`mongodb:${res.dbName}:${res.maskedHost}`),
      uri: res.uri,
      dbName: res.dbName,
    };
  } else if (provider === "s3" || provider === "dynamodb") {
    const [res, meta] = await Promise.all([
      getDecryptedAwsCredentialsInMemory(workspaceId),
      getAwsPublicMetadata(workspaceId),
    ]);
    credential = {
      provider,
      workspaceId,
      fingerprint:
        expectedFingerprint ??
        hashFingerprint(`${provider}:${meta?.updatedAt ?? "0"}:${res.region}`),
      authMethod: res.credentials.authMethod,
      region: res.region,
      bucketName: res.credentials.bucketName,
      tableName: meta?.tableName ?? res.credentials.tableName,
      roleArn:
        res.credentials.authMethod === "iam_role"
          ? res.credentials.roleArn
          : undefined,
      externalId:
        res.credentials.authMethod === "iam_role"
          ? res.credentials.externalId
          : undefined,
      accessKeyId:
        res.credentials.authMethod === "access_keys"
          ? res.credentials.accessKeyId
          : undefined,
      secretAccessKey:
        res.credentials.authMethod === "access_keys"
          ? res.credentials.secretAccessKey
          : undefined,
    };
  } else if (provider === "gcs" || provider === "firestore") {
    const [res, meta] = await Promise.all([
      getDecryptedGcpCredentialsInMemory(workspaceId),
      getGcpPublicMetadata(workspaceId),
    ]);
    credential = {
      provider,
      workspaceId,
      fingerprint:
        expectedFingerprint ??
        hashFingerprint(
          `${provider}:${meta?.updatedAt ?? "0"}:${res.credentials.projectId}`
        ),
      authMethod: res.credentials.authMethod,
      projectId: res.credentials.projectId,
      bucketName: res.credentials.bucketName,
      firestoreDatabaseId: meta?.firestoreDatabaseId,
      serviceAccountJson:
        res.credentials.authMethod === "service_account_key"
          ? JSON.stringify({
              type: "service_account",
              project_id: res.credentials.projectId,
              client_email: res.credentials.clientEmail,
              private_key: res.credentials.privateKey,
            })
          : undefined,
    };
  } else if (provider === "drive") {
    const res = await getDecryptedDriveRefreshTokenInMemory(workspaceId);
    credential = {
      provider: "drive",
      workspaceId,
      fingerprint:
        expectedFingerprint ??
        hashFingerprint(`drive:${res.record.updatedAt}`),
      refreshToken: res.refreshToken,
      rootFolderId: res.record.rootFolderId,
      rootFolderName: res.record.rootFolderName,
    };
  } else {
    throw new StorageError({
      code: "INVALID_CONFIG",
      message: `Unsupported storage provider: ${String(provider)}`,
    });
  }

  memoryVaultCache.set(key, {
    credential,
    expiresAt: now + getSessionVaultTtlMs(),
  });

  return credential;
}
