import fs from "fs";
import { Collection, Db, MongoClient, ObjectId } from "mongodb";
import { getDb, isMongoConfigured } from "@/Backend/DB/mongodb";
import { LOCAL_VAULT_FILE_PATH } from "@/Backend/Storage/MongoDB/config/constants";
import { findConnectorByOrg } from "@/Backend/Storage/MongoDB/models/connector.model";
import { decryptConnectionUri } from "@/Backend/Storage/MongoDB/services/encryption.service";
import type { ConnectorRecord } from "@/Backend/Storage/MongoDB/types/mongodb.types";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";
import { getSharedControlPlaneDb } from "@/Backend/Storage/shared/controlPlane.store";

export class ClientByosStorageRequiredError extends Error {
  readonly statusCode = 503;
  constructor(
    message = "MongoDB storage is disconnected. Connect your MongoDB database under Storage → MongoDB first."
  ) {
    super(message);
    this.name = "ClientByosStorageRequiredError";
  }
}

export interface ClientByosDbContext {
  db: Db;
  dbName: string;
  orgId: string;
  acceptedWorkspaceIds: string[];
  acceptedWorkspaceObjectIds: ObjectId[];
}

interface GlobalByosClientCache {
  clientsByOrg?: Map<string, { uri: string; promise: Promise<MongoClient> }>;
}

const globalForByos = globalThis as unknown as {
  __adstudioxClientByos?: GlobalByosClientCache;
};

function getByosCache(): GlobalByosClientCache {
  if (!globalForByos.__adstudioxClientByos) {
    globalForByos.__adstudioxClientByos = {};
  }
  return globalForByos.__adstudioxClientByos;
}

export async function evictClientByosDb(orgId: string): Promise<void> {
  const cache = getByosCache();
  const entry = cache.clientsByOrg?.get(orgId);
  if (!entry) return;
  cache.clientsByOrg?.delete(orgId);
  try {
    const client = await entry.promise;
    await client.close();
  } catch {
    // ignore close errors during disconnect/rotation
  }
}

async function getConnectedClientForOrg(
  orgId: string,
  uri: string
): Promise<MongoClient> {
  const cache = getByosCache();
  if (!cache.clientsByOrg) {
    cache.clientsByOrg = new Map();
  }

  const existing = cache.clientsByOrg.get(orgId);
  if (existing && existing.uri === uri) {
    try {
      return await existing.promise;
    } catch {
      cache.clientsByOrg.delete(orgId);
    }
  } else if (existing) {
    cache.clientsByOrg.delete(orgId);
    existing.promise.then((c) => c.close()).catch(() => {});
  }

  const client = new MongoClient(uri, {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 8000,
  });

  client.on("close", () => {
    const cur = cache.clientsByOrg?.get(orgId);
    if (cur && cur.uri === uri) {
      cache.clientsByOrg?.delete(orgId);
    }
  });

  const promise = client.connect().catch((err) => {
    cache.clientsByOrg?.delete(orgId);
    throw err;
  });

  cache.clientsByOrg.set(orgId, { uri, promise });
  return promise;
}

async function resolveWorkspaceIdsInClientDb(
  db: Db,
  workspaceId?: string,
  workspaceSlug?: string
): Promise<{ strings: string[]; objectIds: ObjectId[] }> {
  const idSet = new Set<string>();
  if (workspaceId?.trim()) {
    idSet.add(workspaceId.trim());
  }

  if (workspaceSlug?.trim()) {
    try {
      const wsDoc = await db
        .collection<{ _id?: ObjectId }>("workspaces")
        .findOne({ slug: workspaceSlug.trim() }, { projection: { _id: 1 } });
      if (wsDoc?._id) {
        idSet.add(wsDoc._id.toHexString());
      }
    } catch {
      // Optional cross-DB workspace slug lookup
    }
  }

  const strings = Array.from(idSet);
  const objectIds = strings
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  return { strings, objectIds };
}

/**
 * Resolves the active client BYOS MongoDB database WITHOUT falling back to platform MONGODB_URI.
 * Returns null if the workspace's BYOS MongoDB connector is disconnected or not configured.
 */
export async function getClientByosDbContext(params?: {
  storageOrgId?: string;
  workspaceId?: string;
  workspaceSlug?: string;
}): Promise<ClientByosDbContext | null> {
  let orgId = params?.storageOrgId?.trim();
  if (!orgId) {
    const authOrg = await getAuthenticatedStorageOrg().catch(() => null);
    orgId = authOrg?.orgId;
  }
  if (!orgId) {
    return null;
  }

  const connector = await findConnectorByOrg(orgId).catch(() => null);
  if (
    !connector ||
    connector.status === "disconnected" ||
    !connector.encryptedUri
  ) {
    return null;
  }

  let uri: string;
  try {
    uri = decryptConnectionUri(connector.encryptedUri);
  } catch {
    return null;
  }

  let resolvedSlug = params?.workspaceSlug?.trim();
  if (!resolvedSlug && params?.workspaceId && ObjectId.isValid(params.workspaceId) && isMongoConfigured()) {
    try {
      const platformDb = await getDb();
      const wsDoc = await platformDb
        .collection<{ slug?: string }>("workspaces")
        .findOne(
          { _id: new ObjectId(params.workspaceId) },
          { projection: { slug: 1 } }
        );
      resolvedSlug = wsDoc?.slug?.trim();
    } catch {
      // Optional slug lookup
    }
  }

  const client = await getConnectedClientForOrg(orgId, uri);
  const db = client.db(connector.dbName);
  const { strings, objectIds } = await resolveWorkspaceIdsInClientDb(
    db,
    params?.workspaceId,
    resolvedSlug
  );

  return {
    db,
    dbName: connector.dbName,
    orgId,
    acceptedWorkspaceIds: strings,
    acceptedWorkspaceObjectIds: objectIds,
  };
}

export async function requireClientByosDbContext(params?: {
  storageOrgId?: string;
  workspaceId?: string;
  workspaceSlug?: string;
}): Promise<ClientByosDbContext> {
  const ctx = await getClientByosDbContext(params);
  if (!ctx) {
    throw new ClientByosStorageRequiredError();
  }
  return ctx;
}

/**
 * Unauthenticated lookup for hosted Lead Forms (/lead-form/[id]) across active BYOS MongoDB connectors.
 * Returns null if no active BYOS MongoDB connector holds the form.
 */
export async function findActiveClientByosDbByCollectionMatch(
  collectionName: string,
  filter: Record<string, unknown>
): Promise<Db | null> {
  const candidates: ConnectorRecord[] = [];

  try {
    const controlDb = await getSharedControlPlaneDb();
    if (controlDb) {
      const docs = await controlDb
        .collection<ConnectorRecord>("byos_connectors")
        .find({ status: { $ne: "disconnected" } }, { projection: { _id: 0 } })
        .limit(50)
        .toArray();
      candidates.push(...docs);
    }
  } catch {
    // ignore and check local vault
  }

  try {
    if (fs.existsSync(LOCAL_VAULT_FILE_PATH)) {
      const raw = fs.readFileSync(LOCAL_VAULT_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw) as {
        connectors?: Record<string, ConnectorRecord>;
      };
      for (const rec of Object.values(parsed.connectors ?? {})) {
        if (
          rec &&
          rec.status !== "disconnected" &&
          !candidates.some((c) => c.orgId === rec.orgId)
        ) {
          candidates.push(rec);
        }
      }
    }
  } catch {
    // ignore local file errors
  }

  for (const conn of candidates) {
    if (!conn.encryptedUri) continue;
    try {
      const uri = decryptConnectionUri(conn.encryptedUri);
      const client = await getConnectedClientForOrg(conn.orgId, uri);
      const db = client.db(conn.dbName);
      const col: Collection<Record<string, unknown>> = db.collection(collectionName);
      const found = await col.findOne(filter, { projection: { _id: 1 } });
      if (found) {
        return db;
      }
    } catch {
      continue;
    }
  }

  return null;
}
