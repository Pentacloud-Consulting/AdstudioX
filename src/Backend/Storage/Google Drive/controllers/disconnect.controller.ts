import { NextResponse } from "next/server";
import {
  deleteDriveConnectorByOrg,
  getDecryptedDriveRefreshTokenInMemory,
  recordDriveAuditEvent,
} from "../models/connector.model";
import { clearFolderCacheForOrg } from "../services/folder.service";
import {
  requireAuthenticatedOrg,
  revokeGoogleRefreshToken,
} from "../services/oauth.service";
import { evictDriveTokenCache } from "../services/token.service";
import { DriveConnectorError, toErrorResponse } from "../utils/errors";

export async function disconnectController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    let maskedEmail = "Google Account";
    let refreshToken: string | null = null;

    try {
      const creds = await getDecryptedDriveRefreshTokenInMemory(auth.orgId);
      refreshToken = creds.refreshToken;
      maskedEmail = creds.record.maskedEmail;
    } catch (err) {
      if (err instanceof DriveConnectorError && err.statusCode === 404) {
        throw new DriveConnectorError(
          "REAUTH_REQUIRED",
          404,
          "No active Google Drive connector found to disconnect."
        );
      }
    }

    let revokedAtGoogle = false;
    if (refreshToken) {
      const revokeRes = await revokeGoogleRefreshToken(refreshToken);
      revokedAtGoogle = revokeRes.revoked;
    }

    evictDriveTokenCache(auth.orgId);
    clearFolderCacheForOrg(auth.orgId);
    await deleteDriveConnectorByOrg(auth.orgId);

    await recordDriveAuditEvent({
      orgId: auth.orgId,
      action: "disconnect",
      status: "success",
      message: revokedAtGoogle
        ? `Revoked Google OAuth token and disconnected ${maskedEmail}.`
        : `Disconnected ${maskedEmail} locally (Google remote revoke returned non-OK; you can also revoke at myaccount.google.com/permissions).`,
      metadata: {
        revokedAtGoogle,
      },
    });

    return NextResponse.json({
      ok: true,
      disconnected: true,
      revokedAtGoogle,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
