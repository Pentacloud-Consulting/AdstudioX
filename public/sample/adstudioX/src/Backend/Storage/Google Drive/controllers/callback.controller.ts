import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/Backend/Config/env";
import { DRIVE_DASHBOARD_RETURN_PATH } from "../config/constants";
import { recordDriveAuditEvent } from "../models/connector.model";
import {
  enforceDriveRateLimit,
  handleGoogleOAuthCallback,
  requireAuthenticatedOrg,
} from "../services/oauth.service";
import { clearFolderCacheForOrg } from "../services/folder.service";
import { evictDriveTokenCache } from "../services/token.service";
import { DriveConnectorError, mapDriveApiError } from "../utils/errors";

export async function callbackController(
  request: Request
): Promise<NextResponse> {
  const url = new URL(request.url);
  const origin = getRequestOrigin(request);
  let orgIdForAudit: string | null = null;

  try {
    const auth = await requireAuthenticatedOrg();
    orgIdForAudit = auth.orgId;
    enforceDriveRateLimit(auth.orgId, "callback");

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const errorParam = url.searchParams.get("error");

    await handleGoogleOAuthCallback({
      orgId: auth.orgId,
      code,
      state,
      errorParam,
      requestOrigin: origin,
    });

    evictDriveTokenCache(auth.orgId);
    clearFolderCacheForOrg(auth.orgId);

    return NextResponse.redirect(
      `${origin}${DRIVE_DASHBOARD_RETURN_PATH}&status=success`
    );
  } catch (err) {
    const mapped =
      err instanceof DriveConnectorError ? err : mapDriveApiError(err);

    if (orgIdForAudit) {
      await recordDriveAuditEvent({
        orgId: orgIdForAudit,
        action: "connect",
        status: "failed",
        message: `Google OAuth callback failed (${mapped.code}): ${mapped.safeMessage}`,
        metadata: { errorCode: mapped.code },
      }).catch(() => {});
    }

    return NextResponse.redirect(
      `${origin}${DRIVE_DASHBOARD_RETURN_PATH}&error=${encodeURIComponent(mapped.code)}`
    );
  }
}
