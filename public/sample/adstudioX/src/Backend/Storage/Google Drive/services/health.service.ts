import {
  DRIVE_REQUEST_TIMEOUT_MS,
  HEALTH_CHECK_INTERVAL_MS,
} from "../config/constants";
import {
  getDrivePublicMetadata,
  recordDriveAuditEvent,
  updateDriveHealthResult,
} from "../models/connector.model";
import type { DriveConnectorPublicMetadata } from "../types/drive.types";
import { mapDriveApiError } from "../utils/errors";
import { getDriveClientForOrg } from "./drive.service";
import { verifyRootFolderAccess } from "./folder.service";

export async function checkDriveConnectorHealth(
  orgId: string
): Promise<DriveConnectorPublicMetadata | null> {
  const current = await getDrivePublicMetadata(orgId);
  if (!current) return null;

  const startedAt = Date.now();
  try {
    const { drive, rootFolderId } = await getDriveClientForOrg(orgId);
    await drive.about.get(
      { fields: "user(emailAddress)" },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );
    await verifyRootFolderAccess(drive, rootFolderId);

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const updated = await updateDriveHealthResult(orgId, {
      status: "connected",
      lastLatencyMs: latencyMs,
      lastError: null,
    });

    if (current.status !== "connected") {
      await recordDriveAuditEvent({
        orgId,
        action: "health_check",
        status: "success",
        message: "Periodic Google Drive check passed (account + root folder active).",
        latencyMs,
      });
    }

    return updated;
  } catch (err) {
    const mapped = mapDriveApiError(err);
    const nextStatus =
      mapped.code === "REAUTH_REQUIRED" ? "reauth_required" : "error";

    const updated = await updateDriveHealthResult(orgId, {
      status: nextStatus,
      lastLatencyMs: null,
      lastError: mapped.safeMessage,
    });

    await recordDriveAuditEvent({
      orgId,
      action: "health_check",
      status: "failed",
      message: `Periodic Google Drive health check failed: ${mapped.safeMessage}`,
      metadata: { errorCode: mapped.code },
    });

    return updated;
  }
}

export async function refreshDriveHealthIfStale(
  orgId: string,
  force: boolean = false
): Promise<DriveConnectorPublicMetadata | null> {
  const existing = await getDrivePublicMetadata(orgId);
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

  return checkDriveConnectorHealth(orgId);
}
