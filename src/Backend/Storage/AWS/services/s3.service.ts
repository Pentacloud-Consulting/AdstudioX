import {
  DeleteObjectCommand,
  GetBucketLocationCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  AWS_REQUEST_TIMEOUT_MS,
  STS_CREDENTIAL_REFRESH_BUFFER_MS,
} from "../config/constants";
import type {
  AwsPathMapping,
  AwsSecretCredentials,
  AwsWritePipeline,
  PermissionCheckResult,
} from "../types/aws.types";
import {
  maskBucketName,
  normalizeS3Prefix,
  validateBucketName,
} from "../utils/bucket.util";
import { AwsConnectorError, mapAwsSdkError } from "../utils/errors";
import { assumeCustomerIamRole } from "./sts.service";
import { getDecryptedAwsCredentialsInMemory } from "./vault.service";

interface PooledS3Entry {
  client: S3Client;
  bucketName: string;
  region: string;
  expiresAtMs: number | null;
}

declare global {
  var __adstudioxAwsS3Pools: Map<string, PooledS3Entry> | undefined;
}

function getS3PoolMap(): Map<string, PooledS3Entry> {
  if (!globalThis.__adstudioxAwsS3Pools) {
    globalThis.__adstudioxAwsS3Pools = new Map<string, PooledS3Entry>();
  }
  return globalThis.__adstudioxAwsS3Pools;
}

function createS3Client(params: {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}): S3Client {
  return new S3Client({
    region: params.region,
    requestHandler: {
      requestTimeout: AWS_REQUEST_TIMEOUT_MS,
    },
    credentials: {
      accessKeyId: params.accessKeyId,
      secretAccessKey: params.secretAccessKey,
      ...(params.sessionToken ? { sessionToken: params.sessionToken } : {}),
    },
  });
}

async function resolveClientCredentials(
  orgId: string,
  region: string,
  credentials: AwsSecretCredentials
): Promise<{
  client: S3Client;
  expiresAtMs: number | null;
}> {
  if (credentials.authMethod === "iam_role") {
    const stsCreds = await assumeCustomerIamRole({
      orgId,
      region,
      roleArn: credentials.roleArn,
      externalId: credentials.externalId,
    });
    return {
      client: createS3Client({
        region,
        accessKeyId: stsCreds.accessKeyId,
        secretAccessKey: stsCreds.secretAccessKey,
        sessionToken: stsCreds.sessionToken,
      }),
      expiresAtMs: stsCreds.expirationMs,
    };
  }

  return {
    client: createS3Client({
      region,
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
    }),
    expiresAtMs: null,
  };
}

/**
 * Tests HeadBucket, region match, PutObject, and DeleteObject on customer S3 bucket.
 * Always deletes the temporary probe object and destroys the temporary S3Client.
 */
export async function testS3ConnectionPermissions(params: {
  orgId: string;
  region: string;
  prefix: string;
  credentials: AwsSecretCredentials;
}): Promise<{
  ok: true;
  latencyMs: number;
  maskedBucket: string;
  permissions: PermissionCheckResult;
}> {
  const validBucket = validateBucketName(params.credentials.bucketName);
  const maskedBucket = maskBucketName(validBucket);
  const normalizedPrefix = normalizeS3Prefix(params.prefix || "adstudiox/");
  const testKey = `${normalizedPrefix}.adstudiox-test`;

  const permissions: PermissionCheckResult = {
    ...(params.credentials.authMethod === "iam_role" ? { assumeRole: false } : {}),
    headBucket: false,
    regionMatch: false,
    putObject: false,
    deleteObject: false,
  };

  const startedAt = Date.now();
  const resolved = await resolveClientCredentials(
    params.orgId,
    params.region,
    params.credentials
  );

  if (params.credentials.authMethod === "iam_role") {
    permissions.assumeRole = true;
  }

  const client = resolved.client;

  try {
    // 1. HeadBucket + Region match check
    try {
      const headRes = await client.send(
        new HeadBucketCommand({ Bucket: validBucket }),
        { abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS) }
      );
      permissions.headBucket = true;

      let detectedRegion = headRes.BucketRegion;
      if (!detectedRegion) {
        try {
          const loc = await client.send(
            new GetBucketLocationCommand({ Bucket: validBucket }),
            { abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS) }
          );
          detectedRegion = loc.LocationConstraint || "us-east-1";
        } catch {
          detectedRegion = params.region;
        }
      }

      if (detectedRegion && detectedRegion !== params.region) {
        permissions.regionMatch = false;
        throw new AwsConnectorError(
          "REGION_MISMATCH",
          422,
          `Bucket region (${detectedRegion}) does not match selected region (${params.region}).`
        );
      }
      permissions.regionMatch = true;
    } catch (err) {
      throw mapAwsSdkError(err, "s3");
    }

    // 2. Test PutObject under configured prefix
    try {
      await client.send(
        new PutObjectCommand({
          Bucket: validBucket,
          Key: testKey,
          Body: JSON.stringify({
            service: "adstudiox",
            check: "byos_write_probe",
            timestamp: new Date().toISOString(),
          }),
          ContentType: "application/json",
          ServerSideEncryption: "AES256",
        }),
        { abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS) }
      );
      permissions.putObject = true;
    } catch (err) {
      throw mapAwsSdkError(err, "s3");
    }

    // 3. Test DeleteObject cleanup
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: validBucket,
          Key: testKey,
        }),
        { abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS) }
      );
      permissions.deleteObject = true;
    } catch (err) {
      throw mapAwsSdkError(err, "s3");
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: true,
      latencyMs,
      maskedBucket,
      permissions,
    };
  } finally {
    if (permissions.putObject && !permissions.deleteObject) {
      await client
        .send(new DeleteObjectCommand({ Bucket: validBucket, Key: testKey }), {
          abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS),
        })
        .catch(() => {});
    }
    client.destroy();
  }
}

export function evictS3ClientForOrg(orgId: string): void {
  const pools = getS3PoolMap();
  const existing = pools.get(orgId);
  if (!existing) return;

  pools.delete(orgId);
  existing.client.destroy();
}

/**
 * Returns a cached S3Client scoped to the org, automatically refreshing before STS expiry.
 */
export async function getS3ClientForOrg(orgId: string): Promise<{
  client: S3Client;
  bucketName: string;
  region: string;
  pathMapping: AwsPathMapping;
  writePipeline: AwsWritePipeline;
  maskedBucket: string;
}> {
  const vaultData = await getDecryptedAwsCredentialsInMemory(orgId);
  const validBucket = validateBucketName(vaultData.credentials.bucketName);
  const pools = getS3PoolMap();
  const cached = pools.get(orgId);

  const isExpiredOrNearExpiry =
    cached?.expiresAtMs !== null &&
    cached?.expiresAtMs !== undefined &&
    Date.now() >= cached.expiresAtMs - STS_CREDENTIAL_REFRESH_BUFFER_MS;

  if (
    cached &&
    !isExpiredOrNearExpiry &&
    cached.bucketName === validBucket &&
    cached.region === vaultData.region
  ) {
    return {
      client: cached.client,
      bucketName: validBucket,
      region: vaultData.region,
      pathMapping: vaultData.pathMapping,
      writePipeline: vaultData.writePipeline,
      maskedBucket: vaultData.maskedBucket,
    };
  }

  if (cached) {
    evictS3ClientForOrg(orgId);
  }

  const resolved = await resolveClientCredentials(
    orgId,
    vaultData.region,
    vaultData.credentials
  );

  pools.set(orgId, {
    client: resolved.client,
    bucketName: validBucket,
    region: vaultData.region,
    expiresAtMs: resolved.expiresAtMs,
  });

  return {
    client: resolved.client,
    bucketName: validBucket,
    region: vaultData.region,
    pathMapping: vaultData.pathMapping,
    writePipeline: vaultData.writePipeline,
    maskedBucket: vaultData.maskedBucket,
  };
}
