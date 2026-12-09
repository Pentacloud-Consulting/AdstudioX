import { HeadBucketCommand } from "@aws-sdk/client-s3";
import {
  AWS_REQUEST_TIMEOUT_MS,
  HEALTH_CHECK_INTERVAL_MS,
} from "../config/constants";
import type { AwsConnectorPublicMetadata } from "../types/aws.types";
import { mapAwsSdkError } from "../utils/errors";
import { recordAwsAuditEvent } from "./audit.service";
import { evictS3ClientForOrg, getS3ClientForOrg } from "./s3.service";
import { getAwsPublicMetadata, recordAwsHealthResult } from "./vault.service";

export async function checkAwsConnectorHealth(
  orgId: string
): Promise<AwsConnectorPublicMetadata | null> {
  const current = await getAwsPublicMetadata(orgId);
  if (!current) return null;

  const startedAt = Date.now();
  try {
    const { client, bucketName } = await getS3ClientForOrg(orgId);
    await client.send(new HeadBucketCommand({ Bucket: bucketName }), {
      abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);

    const updated = await recordAwsHealthResult(orgId, {
      status: "connected",
      lastLatencyMs: latencyMs,
      lastError: null,
    });

    if (current.status !== "connected") {
      await recordAwsAuditEvent({
        orgId,
        action: "health_check",
        status: "success",
        message: "Periodic HeadBucket check succeeded and restored connector status.",
        latencyMs,
      });
    }

    return updated;
  } catch (err) {
    evictS3ClientForOrg(orgId);
    const mapped = mapAwsSdkError(err, "s3");
    const updated = await recordAwsHealthResult(orgId, {
      status: "error",
      lastLatencyMs: null,
      lastError: mapped.safeMessage,
    });

    await recordAwsAuditEvent({
      orgId,
      action: "health_check",
      status: "failed",
      message: `Periodic HeadBucket health check failed: ${mapped.safeMessage}`,
      metadata: { errorCode: mapped.code },
    });

    return updated;
  }
}

export async function refreshAwsHealthIfStale(
  orgId: string,
  force: boolean = false
): Promise<AwsConnectorPublicMetadata | null> {
  const existing = await getAwsPublicMetadata(orgId);
  if (!existing) return null;

  const lastCheckedMs = existing.lastTestedAt
    ? Date.parse(existing.lastTestedAt)
    : 0;
  const isStale =
    Number.isNaN(lastCheckedMs) ||
    Date.now() - lastCheckedMs >= HEALTH_CHECK_INTERVAL_MS;

  if (!force && !isStale) {
    return existing;
  }

  return checkAwsConnectorHealth(orgId);
}
