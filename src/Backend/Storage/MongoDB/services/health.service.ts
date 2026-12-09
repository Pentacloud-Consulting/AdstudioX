import { HEALTH_CHECK_INTERVAL_MS } from "../config/constants";
import type { ConnectorPublicMetadata } from "../types/mongodb.types";
import { mapDriverError } from "../utils/errors";
import { recordAuditEvent } from "./audit.service";
import { evictClientForOrg, getClientForOrg } from "./connection.service";
import { getPublicMetadata, recordHealthResult } from "./vault.service";

/**
 * Executes a ping health check against the customer's active MongoDB connector
 * and persists the updated status/latency metadata.
 */
export async function checkConnectorHealth(
  orgId: string
): Promise<ConnectorPublicMetadata | null> {
  const current = await getPublicMetadata(orgId);
  if (!current) return null;

  const startedAt = Date.now();
  try {
    const { db } = await getClientForOrg(orgId);
    await db.command({ ping: 1 });
    const latencyMs = Math.max(1, Date.now() - startedAt);

    const updated = await recordHealthResult(orgId, {
      status: "connected",
      lastLatencyMs: latencyMs,
      lastError: null,
    });

    if (current.status !== "connected") {
      await recordAuditEvent({
        orgId,
        action: "health_check",
        status: "success",
        message: "Connector health check recovered and verified cluster ping.",
        latencyMs,
      });
    }

    return updated;
  } catch (err) {
    await evictClientForOrg(orgId);
    const mapped = mapDriverError(err);
    const updated = await recordHealthResult(orgId, {
      status: "error",
      lastLatencyMs: null,
      lastError: mapped.safeMessage,
    });

    await recordAuditEvent({
      orgId,
      action: "health_check",
      status: "failed",
      message: `Periodic health check failed: ${mapped.safeMessage}`,
      metadata: { errorCode: mapped.code },
    });

    return updated;
  }
}

/**
 * Refreshes connector health automatically if `force` is true or the last check is stale.
 */
export async function refreshHealthIfStale(
  orgId: string,
  force: boolean = false
): Promise<ConnectorPublicMetadata | null> {
  const existing = await getPublicMetadata(orgId);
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

  return checkConnectorHealth(orgId);
}
