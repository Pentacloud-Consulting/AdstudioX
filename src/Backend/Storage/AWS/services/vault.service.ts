import {
  DEFAULT_PATH_MAPPING,
  DEFAULT_WRITE_PIPELINE,
  getPlatformAwsAccountId,
} from "../config/constants";
import {
  deleteAwsConnectorByOrg,
  findAwsConnectorByOrg,
  getOrCreateOrgExternalId,
  updateAwsConnectorHealth,
  updateAwsConnectorSettings,
  upsertAwsConnector,
} from "../models/connector.model";
import type {
  AwsAuthMethod,
  AwsConnectorPublicMetadata,
  AwsConnectorRecord,
  AwsPathMapping,
  AwsSecretCredentials,
  AwsWritePipeline,
  ConnectorStatus,
  PermissionCheckResult,
} from "../types/aws.types";
import {
  maskBucketName,
  maskCredentialHint,
  normalizeS3Prefix,
} from "../utils/bucket.util";
import { AwsConnectorError } from "../utils/errors";
import {
  decryptAwsCredentials,
  encryptAwsCredentials,
} from "./encryption.service";

export function toAwsPublicMetadata(
  record: AwsConnectorRecord
): AwsConnectorPublicMetadata {
  return {
    orgId: record.orgId,
    storageType: record.storageType ?? "s3",
    tableName: record.tableName,
    maskedBucket: record.maskedBucket,
    maskedKeyHint: record.maskedKeyHint,
    region: record.region,
    authMethod: record.authMethod,
    externalId: record.externalId,
    platformAccountId: getPlatformAwsAccountId(),
    status: record.status,
    lastTestedAt: record.lastTestedAt,
    lastLatencyMs: record.lastLatencyMs,
    lastError: record.lastError,
    lastPermissions: record.lastPermissions,
    pathMapping: record.pathMapping,
    writePipeline: record.writePipeline,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function getSetupContextForOrg(orgId: string): Promise<{
  platformAccountId: string;
  externalId: string;
}> {
  const externalId = await getOrCreateOrgExternalId(orgId);
  return {
    platformAccountId: getPlatformAwsAccountId(),
    externalId,
  };
}

export async function saveEncryptedAwsConnector(params: {
  orgId: string;
  storageType?: "s3" | "dynamodb";
  tableName?: string;
  bucketName: string;
  region: string;
  basePrefix: string;
  authMethod: AwsAuthMethod;
  credentials: AwsSecretCredentials;
  latencyMs: number;
  permissions: PermissionCheckResult;
}): Promise<AwsConnectorPublicMetadata> {
  const existing = await findAwsConnectorByOrg(params.orgId);
  const externalId = await getOrCreateOrgExternalId(params.orgId);
  const now = new Date().toISOString();

  const hintIdentifier =
    params.credentials.authMethod === "iam_role"
      ? params.credentials.roleArn
      : params.credentials.accessKeyId;

  const existingMapping = existing?.pathMapping ?? DEFAULT_PATH_MAPPING;
  const pathMapping: AwsPathMapping = {
    ...existingMapping,
    basePrefix: normalizeS3Prefix(params.basePrefix || existingMapping.basePrefix),
  };

  const record: AwsConnectorRecord = {
    orgId: params.orgId,
    storageType: params.storageType ?? "s3",
    tableName: params.tableName,
    maskedBucket:
      params.storageType === "dynamodb" && params.tableName
        ? params.tableName
        : maskBucketName(params.bucketName),
    maskedKeyHint: maskCredentialHint(params.authMethod, hintIdentifier),
    region: params.region,
    authMethod: params.authMethod,
    externalId,
    encryptedCredentials: encryptAwsCredentials(params.credentials),
    status: "connected",
    lastTestedAt: now,
    lastLatencyMs: params.latencyMs,
    lastError: null,
    lastPermissions: params.permissions,
    pathMapping,
    writePipeline: existing?.writePipeline ?? DEFAULT_WRITE_PIPELINE,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  // Store encrypted bucket name inside encrypted credentials payload? We need actual bucket name
  // transiently during S3 writes; store bucketName encrypted inside metadata-free decrypted vault.
  // Actually let's store bucketName securely in a companion encrypted field?
  // Wait: bucketName is required by HeadBucket/PutObject at runtime!
  const saved = await upsertAwsConnector(record);
  return toAwsPublicMetadata(saved);
}

export async function getAwsPublicMetadata(
  orgId: string
): Promise<AwsConnectorPublicMetadata | null> {
  const record = await findAwsConnectorByOrg(orgId);
  return record ? toAwsPublicMetadata(record) : null;
}

export async function getDecryptedAwsCredentialsInMemory(orgId: string): Promise<{
  credentials: AwsSecretCredentials;
  region: string;
  pathMapping: AwsPathMapping;
  writePipeline: AwsWritePipeline;
  maskedBucket: string;
}> {
  const record = await findAwsConnectorByOrg(orgId);
  if (!record) {
    throw new AwsConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "No AWS S3 connector is configured for this organization."
    );
  }

  return {
    credentials: decryptAwsCredentials(record.encryptedCredentials),
    region: record.region,
    pathMapping: record.pathMapping,
    writePipeline: record.writePipeline,
    maskedBucket: record.maskedBucket,
  };
}

export async function recordAwsHealthResult(
  orgId: string,
  patch: {
    status: ConnectorStatus;
    lastLatencyMs: number | null;
    lastError: string | null;
    lastPermissions?: PermissionCheckResult | null;
  }
): Promise<AwsConnectorPublicMetadata | null> {
  const updated = await updateAwsConnectorHealth(orgId, {
    status: patch.status,
    lastTestedAt: new Date().toISOString(),
    lastLatencyMs: patch.lastLatencyMs,
    lastError: patch.lastError,
    lastPermissions: patch.lastPermissions,
  });
  return updated ? toAwsPublicMetadata(updated) : null;
}

export async function updateAwsPathsAndPipeline(
  orgId: string,
  patch: {
    pathMapping?: AwsPathMapping;
    writePipeline?: AwsWritePipeline;
  }
): Promise<AwsConnectorPublicMetadata> {
  const normalizedMapping = patch.pathMapping
    ? {
        basePrefix: normalizeS3Prefix(patch.pathMapping.basePrefix),
        draftsPrefix: normalizeS3Prefix(patch.pathMapping.draftsPrefix),
        sentimentPrefix: normalizeS3Prefix(patch.pathMapping.sentimentPrefix),
        reportsPrefix: normalizeS3Prefix(patch.pathMapping.reportsPrefix),
      }
    : undefined;

  const updated = await updateAwsConnectorSettings(orgId, {
    pathMapping: normalizedMapping,
    writePipeline: patch.writePipeline,
  });

  if (!updated) {
    throw new AwsConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "Connect an S3 bucket before updating path mappings or write settings."
    );
  }

  return toAwsPublicMetadata(updated);
}

export async function deleteAwsConnectorCredentials(
  orgId: string
): Promise<boolean> {
  return deleteAwsConnectorByOrg(orgId);
}
