import { NextResponse } from "next/server";
import {
  recordDriveAuditEvent,
  updateDriveHealthResult,
} from "../models/connector.model";
import { testDriveConnectionChecks } from "../services/drive.service";
import {
  enforceDriveRateLimit,
  requireAuthenticatedOrg,
} from "../services/oauth.service";
import { mapDriveApiError, toErrorResponse } from "../utils/errors";

export async function testController(): Promise<NextResponse> {
  let orgIdForAudit: string | null = null;

  try {
    const auth = await requireAuthenticatedOrg();
    orgIdForAudit = auth.orgId;
    enforceDriveRateLimit(auth.orgId, "test");

    const result = await testDriveConnectionChecks(auth.orgId);

    await updateDriveHealthResult(auth.orgId, {
      status: "connected",
      lastLatencyMs: result.latencyMs,
      lastError: null,
      lastChecks: result.checks,
    });

    await recordDriveAuditEvent({
      orgId: auth.orgId,
      action: "test",
      status: "success",
      message: "Verified Google Drive token refresh, account, root folder, and file upload.",
      latencyMs: result.latencyMs,
    });

    return NextResponse.json({
      ok: true,
      latencyMs: result.latencyMs,
      checks: result.checks,
    });
  } catch (err) {
    if (orgIdForAudit) {
      const mapped = mapDriveApiError(err);
      if (mapped.code !== "RATE_LIMITED") {
        await updateDriveHealthResult(orgIdForAudit, {
          status: mapped.code === "REAUTH_REQUIRED" ? "reauth_required" : "error",
          lastLatencyMs: null,
          lastError: mapped.safeMessage,
        }).catch(() => {});

        await recordDriveAuditEvent({
          orgId: orgIdForAudit,
          action: "test",
          status: "failed",
          message: `Drive verification failed: ${mapped.safeMessage}`,
          metadata: { errorCode: mapped.code },
        }).catch(() => {});
      }
    }
    return toErrorResponse(err);
  }
}
