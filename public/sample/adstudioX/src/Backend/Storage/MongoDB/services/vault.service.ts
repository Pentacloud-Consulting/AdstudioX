import {
  DEFAULT_COLLECTION_MAPPING,
  DEFAULT_WRITE_SETTINGS,
} from "../config/constants";
import {
  deleteConnectorByOrg,
  findConnectorByOrg,
  updateConnectorHealth,
  updateConnectorSettings,
  upsertConnector,
} from "../models/connector.model";
import type {
  CollectionMapping,
  ConnectorPublicMetadata,
  ConnectorRecord,
  ConnectorStatus,
  WriteSettings,
} from "../types/mongodb.types";
import { MongoConnectorError } from "../utils/errors";
import { maskMongoHost } from "../utils/uri.util";
import {
  decryptConnectionUri,
  encryptConnectionUri,
} from "./encryption.service";

export function toPublicMetadata(
  record: ConnectorRecord
): ConnectorPublicMetadata {
  return {
    orgId: record.orgId,
    maskedHost: record.maskedHost,
    dbName: record.dbName,
    status: record.status,
    lastTestedAt: record.lastTestedAt,
    lastLatencyMs: record.lastLatencyMs,
    lastError: record.lastError,
    collectionMapping: record.collectionMapping,
    writeSettings: record.writeSettings,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function saveEncryptedConnector(params: {
  orgId: string;
  uri: string;
  dbName: string;
  latencyMs: number;
  collectionMapping?: CollectionMapping;
}): Promise<ConnectorPublicMetadata> {
  const existing = await findConnectorByOrg(params.orgId);
  const now = new Date().toISOString();

  const record: ConnectorRecord = {
    orgId: params.orgId,
    maskedHost: maskMongoHost(params.uri),
    dbName: params.dbName,
    encryptedUri: encryptConnectionUri(params.uri),
    status: "connected",
    lastTestedAt: now,
    lastLatencyMs: params.latencyMs,
    lastError: null,
    collectionMapping:
      params.collectionMapping ??
      existing?.collectionMapping ??
      DEFAULT_COLLECTION_MAPPING,
    writeSettings: existing?.writeSettings ?? DEFAULT_WRITE_SETTINGS,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const saved = await upsertConnector(record);
  return toPublicMetadata(saved);
}

export async function getPublicMetadata(
  orgId: string
): Promise<ConnectorPublicMetadata | null> {
  const record = await findConnectorByOrg(orgId);
  return record ? toPublicMetadata(record) : null;
}

/**
 * Internal-only helper: decrypts connection URI in memory for pool creation or ping checks.
 * Never expose return values across API responses or logs.
 */
export async function getDecryptedCredentialsInMemory(orgId: string): Promise<{
  uri: string;
  dbName: string;
  collectionMapping: CollectionMapping;
  writeSettings: WriteSettings;
  maskedHost: string;
}> {
  const record = await findConnectorByOrg(orgId);
  if (!record) {
    throw new MongoConnectorError(
      "NOT_FOUND",
      404,
      "No MongoDB connector is configured for this organization."
    );
  }

  return {
    uri: decryptConnectionUri(record.encryptedUri),
    dbName: record.dbName,
    collectionMapping: record.collectionMapping,
    writeSettings: record.writeSettings,
    maskedHost: record.maskedHost,
  };
}

export async function recordHealthResult(
  orgId: string,
  patch: {
    status: ConnectorStatus;
    lastLatencyMs: number | null;
    lastError: string | null;
  }
): Promise<ConnectorPublicMetadata | null> {
  const updated = await updateConnectorHealth(orgId, {
    status: patch.status,
    lastTestedAt: new Date().toISOString(),
    lastLatencyMs: patch.lastLatencyMs,
    lastError: patch.lastError,
  });
  return updated ? toPublicMetadata(updated) : null;
}

export async function updateCollectionAndWriteConfig(
  orgId: string,
  patch: {
    collectionMapping?: CollectionMapping;
    writeSettings?: WriteSettings;
  }
): Promise<ConnectorPublicMetadata> {
  const updated = await updateConnectorSettings(orgId, patch);
  if (!updated) {
    throw new MongoConnectorError(
      "NOT_FOUND",
      404,
      "Connect a MongoDB cluster before updating collection settings."
    );
  }
  return toPublicMetadata(updated);
}

export async function deleteConnectorCredentials(orgId: string): Promise<boolean> {
  return deleteConnectorByOrg(orgId);
}
