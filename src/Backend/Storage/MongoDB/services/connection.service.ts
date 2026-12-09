import { MongoClient, type Db } from "mongodb";
import {
  CONNECT_TIMEOUT_MS,
  SERVER_SELECTION_TIMEOUT_MS,
} from "../config/constants";
import type {
  CollectionMapping,
  WriteSettings,
} from "../types/mongodb.types";
import { mapDriverError } from "../utils/errors";
import {
  assertUriIsSafe,
  maskMongoHost,
  validateDatabaseName,
} from "../utils/uri.util";
import { getDecryptedCredentialsInMemory } from "./vault.service";

interface PooledEntry {
  client: MongoClient;
  dbName: string;
  createdAt: number;
}

declare global {
  var __adstudioxTenantPools: Map<string, PooledEntry> | undefined;
}

function getPoolMap(): Map<string, PooledEntry> {
  if (!globalThis.__adstudioxTenantPools) {
    globalThis.__adstudioxTenantPools = new Map<string, PooledEntry>();
  }
  return globalThis.__adstudioxTenantPools;
}

/**
 * Tests a MongoDB URI + database by running a ping command with a short-lived client
 * that is always closed in `finally`.
 */
export async function testTemporaryConnection(
  uri: string,
  dbName: string
): Promise<{ ok: true; latencyMs: number; maskedHost: string }> {
  const validDb = validateDatabaseName(dbName);
  await assertUriIsSafe(uri);
  const maskedHost = maskMongoHost(uri);

  const client = new MongoClient(uri, {
    connectTimeoutMS: CONNECT_TIMEOUT_MS,
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    maxPoolSize: 1,
    minPoolSize: 0,
  });

  const startedAt = Date.now();
  try {
    await client.connect();
    await client.db(validDb).command({ ping: 1 });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    return { ok: true, latencyMs, maskedHost };
  } catch (err) {
    throw mapDriverError(err);
  } finally {
    await client.close().catch(() => {});
  }
}

/**
 * Evicts and closes any pooled MongoClient for the organization.
 */
export async function evictClientForOrg(orgId: string): Promise<void> {
  const pools = getPoolMap();
  const entry = pools.get(orgId);
  if (!entry) return;

  pools.delete(orgId);
  await entry.client.close().catch(() => {});
}

/**
 * Returns a pooled customer MongoDB handle for direct BYOS writes and health checks.
 * Decrypts the URI only in memory on pool miss.
 */
export async function getClientForOrg(orgId: string): Promise<{
  client: MongoClient;
  db: Db;
  collectionMapping: CollectionMapping;
  writeSettings: WriteSettings;
  maskedHost: string;
}> {
  const creds = await getDecryptedCredentialsInMemory(orgId);
  const validDb = validateDatabaseName(creds.dbName);
  const pools = getPoolMap();
  const existing = pools.get(orgId);

  if (existing && existing.dbName === validDb) {
    return {
      client: existing.client,
      db: existing.client.db(validDb),
      collectionMapping: creds.collectionMapping,
      writeSettings: creds.writeSettings,
      maskedHost: creds.maskedHost,
    };
  }

  if (existing) {
    await evictClientForOrg(orgId);
  }

  await assertUriIsSafe(creds.uri);

  const client = new MongoClient(creds.uri, {
    connectTimeoutMS: CONNECT_TIMEOUT_MS,
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    maxPoolSize: 10,
    minPoolSize: 1,
  });

  try {
    await client.connect();
    pools.set(orgId, {
      client,
      dbName: validDb,
      createdAt: Date.now(),
    });
    return {
      client,
      db: client.db(validDb),
      collectionMapping: creds.collectionMapping,
      writeSettings: creds.writeSettings,
      maskedHost: creds.maskedHost,
    };
  } catch (err) {
    await client.close().catch(() => {});
    throw mapDriverError(err);
  }
}
