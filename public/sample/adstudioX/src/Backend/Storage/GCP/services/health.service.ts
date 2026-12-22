import { HEALTH_CHECK_INTERVAL_MS } from "../config/constants";
import {
  getGcpPublicMetadata,
  recordGcpAuditEvent,
  recordGcpHealthResult,
} from "../models/connector.model";
import type { GcpConnectorPublicMetadata } from "../types/gcp.types";
import { mapGcsSdkError } from "../utils/errors";
import { withGcsTimeout } from "./auth.service";
import { evictGcsClientForOrg, getPooledGcsClientForOrg } from "./gcs.service";
import { verifyBucketOwnershipLabel } from "./verification.service";

export async function checkGcpConnectorHealth(
  orgId: string
): Promise<GcpConnectorPublicMetadata | null> {
  const current = await getGcpPublicMetadata(orgId);
  if (!current) return null;

  const startedAt = Date.now();
  try {
    const { storage, bucketName, verificationToken } =
      await getPooledGcsClientForOrg(orgId);
    const [metadata] = await withGcsTimeout(storage.bucket(bucketName).getMetadata());
    verifyBucketOwnershipLabel(
      metadata.labels as Record<string, string> | undefined,
      verificationToken
    );

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const updated = await recordGcpHealthResult(orgId, {
      status: "connected",
      lastLatencyMs: latencyMs,
      lastError: null,
    });

    if (current.status !== "connected") {
      await recordGcpAuditEvent({
        orgId,
        action: "health_check",
        status: "success",
        message: "Periodic GCS bucket health check succeeded.",
        latencyMs,
      });
    }

    return updated;
  } catch (err) {
    evictGcsClientForOrg(orgId);
    const mapped = mapGcsSdkError(err);
    const updated = await recordGcpHealthResult(orgId, {
      status: "error",
      lastLatencyMs: null,
      lastError: mapped.safeMessage,
    });

    await recordGcpAuditEvent({
      orgId,
      action: "health_check",
      status: "failed",
      message: `Periodic GCS health check failed: ${mapped.safeMessage}`,
      metadata: { errorCode: mapped.code },
    });

    return updated;
  }
}

export async function refreshGcpHealthIfStale(
  orgId: string,
  force: boolean = false
): Promise<GcpConnectorPublicMetadata | null> {
  const existing = await getGcpPublicMetadata(orgId);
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

  return checkGcpConnectorHealth(orgId);
}
