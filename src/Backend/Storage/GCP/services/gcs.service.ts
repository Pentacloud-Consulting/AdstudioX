import type { Storage } from "@google-cloud/storage";
import { GCS_CLIENT_CACHE_TTL_MS } from "../config/constants";
import { getDecryptedGcpCredentialsInMemory } from "../models/connector.model";
import type {
  GcpPathMapping,
  GcpSecretCredentials,
  GcpVerificationCheck,
  GcpWritePipeline,
} from "../types/gcp.types";
import {
  maskGcpIdentifier,
  validateGcpBucketName,
  validateGcpProjectId,
} from "../utils/bucket.util";
import { GcpConnectorError, mapGcsSdkError } from "../utils/errors";
import { createGcsStorageClient, withGcsTimeout } from "./auth.service";
import { verifyBucketOwnershipLabel } from "./verification.service";
import { normalizeObjectPrefix } from "../../shared/writer.util";

interface PooledGcsEntry {
  storage: Storage;
  bucketName: string;
  projectId: string;
  location: string;
  expiresAtMs: number;
}

declare global {
  var __adstudioxGcsPools: Map<string, PooledGcsEntry> | undefined;
}

function getGcsPoolMap(): Map<string, PooledGcsEntry> {
  if (!globalThis.__adstudioxGcsPools) {
    globalThis.__adstudioxGcsPools = new Map<string, PooledGcsEntry>();
  }
  return globalThis.__adstudioxGcsPools;
}

/**
 * Executes full GCS verification: auth, bucket metadata + location match,
 * server-pinned ownership label check, test object upload, and cleanup delete.
 */
export async function testGcsConnectionChecks(params: {
  location: string;
  prefix: string;
  credentials: GcpSecretCredentials;
  expectedVerificationToken: string;
}): Promise<{
  ok: true;
  latencyMs: number;
  maskedBucket: string;
  maskedProject: string;
  checks: GcpVerificationCheck[];
}> {
  const validProject = validateGcpProjectId(params.credentials.projectId);
  const validBucket = validateGcpBucketName(params.credentials.bucketName);
  const maskedBucket = maskGcpIdentifier(validBucket);
  const maskedProject = maskGcpIdentifier(validProject);
  const normalizedPrefix = normalizeObjectPrefix(params.prefix || "adstudiox/");
  const probeKey = `${normalizedPrefix}.adstudiox-test`;

  const checks: GcpVerificationCheck[] = [];
  const startedAt = Date.now();
  const storage = createGcsStorageClient(params.credentials);

  checks.push({
    name: "Credential Init",
    passed: true,
    message:
      params.credentials.authMethod === "grant_access"
        ? "Initialized platform service account client."
        : "Parsed customer service account JSON key.",
  });

  const bucket = storage.bucket(validBucket);
  let uploadedProbe = false;

  try {
    // 1. Fetch bucket metadata & verify location
    let metadata;
    try {
      const [meta] = await withGcsTimeout(bucket.getMetadata());
      metadata = meta;
    } catch (err) {
      throw mapGcsSdkError(err);
    }

    const actualLocation = (metadata.location || "").toLowerCase();
    const expectedLocation = params.location.toLowerCase();
    if (actualLocation && actualLocation !== expectedLocation) {
      checks.push({
        name: "Bucket & Location",
        passed: false,
        message: `Bucket location (${metadata.location}) does not match selected (${params.location}).`,
      });
      throw new GcpConnectorError(
        "LOCATION_MISMATCH",
        422,
        `Bucket location (${metadata.location}) does not match selected location (${params.location}).`
      );
    }

    checks.push({
      name: "Bucket & Location",
      passed: true,
      message: `Verified bucket access in ${metadata.location || params.location}.`,
    });

    // 2. Verify bucket ownership label matches org verification token
    const ownershipCheck = verifyBucketOwnershipLabel(
      metadata.labels as Record<string, string> | undefined,
      params.expectedVerificationToken
    );
    checks.push(ownershipCheck);

    // 3. Upload small probe object under <prefix>.adstudiox-test
    try {
      const file = bucket.file(probeKey);
      await withGcsTimeout(
        file.save(
          JSON.stringify({
            service: "adstudiox",
            check: "byos_gcs_probe",
            timestamp: new Date().toISOString(),
          }),
          {
            contentType: "application/json",
            resumable: false,
          }
        )
      );
      uploadedProbe = true;
      checks.push({
        name: "Object Write",
        passed: true,
        message: `Uploaded test object to ${probeKey}.`,
      });
    } catch (err) {
      throw mapGcsSdkError(err);
    }

    // 4. Delete probe object
    try {
      await withGcsTimeout(
        bucket.file(probeKey).delete({ ignoreNotFound: true })
      );
      uploadedProbe = false;
      checks.push({
        name: "Object Cleanup",
        passed: true,
        message: "Removed temporary test object cleanly.",
      });
    } catch (err) {
      throw mapGcsSdkError(err);
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: true,
      latencyMs,
      maskedBucket,
      maskedProject,
      checks,
    };
  } finally {
    if (uploadedProbe) {
      await withGcsTimeout(
        bucket.file(probeKey).delete({ ignoreNotFound: true })
      ).catch(() => {});
    }
  }
}

export function evictGcsClientForOrg(orgId: string): void {
  const pools = getGcsPoolMap();
  pools.delete(orgId);
}

/**
 * Returns a pooled Storage client for the org, refreshing on TTL expiry.
 * Decrypts credentials only in memory on cache miss.
 */
export async function getPooledGcsClientForOrg(orgId: string): Promise<{
  storage: Storage;
  bucketName: string;
  projectId: string;
  location: string;
  verificationToken: string;
  pathMapping: GcpPathMapping;
  writePipeline: GcpWritePipeline;
  maskedBucket: string;
}> {
  const vaultData = await getDecryptedGcpCredentialsInMemory(orgId);
  const validProject = validateGcpProjectId(vaultData.credentials.projectId);
  const validBucket = validateGcpBucketName(vaultData.credentials.bucketName);

  const pools = getGcsPoolMap();
  const cached = pools.get(orgId);

  if (
    cached &&
    Date.now() < cached.expiresAtMs &&
    cached.bucketName === validBucket &&
    cached.projectId === validProject &&
    cached.location === vaultData.location
  ) {
    return {
      storage: cached.storage,
      bucketName: validBucket,
      projectId: validProject,
      location: vaultData.location,
      verificationToken: vaultData.verificationToken,
      pathMapping: vaultData.pathMapping,
      writePipeline: vaultData.writePipeline,
      maskedBucket: vaultData.maskedBucket,
    };
  }

  const storage = createGcsStorageClient(vaultData.credentials);
  pools.set(orgId, {
    storage,
    bucketName: validBucket,
    projectId: validProject,
    location: vaultData.location,
    expiresAtMs: Date.now() + GCS_CLIENT_CACHE_TTL_MS,
  });

  return {
    storage,
    bucketName: validBucket,
    projectId: validProject,
    location: vaultData.location,
    verificationToken: vaultData.verificationToken,
    pathMapping: vaultData.pathMapping,
    writePipeline: vaultData.writePipeline,
    maskedBucket: vaultData.maskedBucket,
  };
}
