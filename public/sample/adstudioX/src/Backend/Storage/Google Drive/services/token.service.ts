import type { Auth } from "googleapis";
import { ACCESS_TOKEN_REFRESH_BUFFER_MS } from "../config/constants";
import {
  getDecryptedDriveRefreshTokenInMemory,
  recordDriveAuditEvent,
  updateDriveHealthResult,
} from "../models/connector.model";
import { DriveConnectorError, isInvalidGrantError } from "../utils/errors";
import { createOAuth2Client } from "./oauth.service";

interface CachedAccessTokenEntry {
  oauth2Client: Auth.OAuth2Client;
  expiresAtMs: number;
}

declare global {
  var __adstudioxDriveAccessTokens: Map<string, CachedAccessTokenEntry> | undefined;
}

function getTokenCacheMap(): Map<string, CachedAccessTokenEntry> {
  if (!globalThis.__adstudioxDriveAccessTokens) {
    globalThis.__adstudioxDriveAccessTokens = new Map<string, CachedAccessTokenEntry>();
  }
  return globalThis.__adstudioxDriveAccessTokens;
}

export function evictDriveTokenCache(orgId: string): void {
  getTokenCacheMap().delete(orgId);
}

/**
 * Returns an authenticated OAuth2Client with a fresh access token cached per org.
 * Handles `invalid_grant` immediately by marking the connector `reauth_required`.
 */
export async function getValidDriveAuthClient(
  orgId: string
): Promise<Auth.OAuth2Client> {
  const cache = getTokenCacheMap();
  const cached = cache.get(orgId);

  if (
    cached &&
    Date.now() < cached.expiresAtMs - ACCESS_TOKEN_REFRESH_BUFFER_MS
  ) {
    return cached.oauth2Client;
  }

  const { refreshToken } = await getDecryptedDriveRefreshTokenInMemory(orgId);
  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  try {
    const tokenResponse = await oauth2Client.getAccessToken();
    if (!tokenResponse.token) {
      throw new DriveConnectorError(
        "REAUTH_REQUIRED",
        401,
        "Unable to obtain a fresh Google Drive access token."
      );
    }

    const expiryDate =
      oauth2Client.credentials.expiry_date ?? Date.now() + 55 * 60 * 1000;

    cache.set(orgId, {
      oauth2Client,
      expiresAtMs: expiryDate,
    });

    return oauth2Client;
  } catch (err) {
    evictDriveTokenCache(orgId);

    if (isInvalidGrantError(err)) {
      const msg =
        "Google Drive access was revoked or expired. Reconnect your Google account.";
      await updateDriveHealthResult(orgId, {
        status: "reauth_required",
        lastLatencyMs: null,
        lastError: msg,
      }).catch(() => {});

      await recordDriveAuditEvent({
        orgId,
        action: "reauth_required",
        status: "failed",
        message: msg,
      }).catch(() => {});

      throw new DriveConnectorError("REAUTH_REQUIRED", 401, msg);
    }

    throw err;
  }
}
