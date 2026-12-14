import { decryptToken, encryptToken } from "../crypto/tokens";
import { refreshAccessToken } from "./client";
import { getLinkedInAppConfig, isLinkedInMemberEnabled } from "./config";
import { linkedInStore, type LinkedInStore } from "./store";

export const LINKEDIN_REFRESH_AGE_DAYS = 45;

export async function runLinkedInTokenRefresh(
  store: LinkedInStore = linkedInStore
): Promise<{ checked: number; refreshed: number; failed: number }> {
  const appKeys = isLinkedInMemberEnabled()
    ? (["ads", "community", "member"] as const)
    : (["ads", "community"] as const);
  let checked = 0;
  let refreshed = 0;
  let failed = 0;

  for (const appKey of appKeys) {
    const eligible = await store.findConnectionsEligibleForRefresh(
      appKey,
      LINKEDIN_REFRESH_AGE_DAYS
    );
    if (eligible.length === 0) continue;

    checked += eligible.length;
    const config = getLinkedInAppConfig(appKey);

    for (const conn of eligible) {
      try {
        if (!conn.encryptedRefreshToken) {
          continue;
        }

        const plainRefreshToken = decryptToken(conn.encryptedRefreshToken);
        const tokenRes = await refreshAccessToken(config, plainRefreshToken);

        const nowMs = Date.now();
        const nextEncryptedAccess = encryptToken(tokenRes.accessToken);
        const nextEncryptedRefresh = tokenRes.refreshToken
          ? encryptToken(tokenRes.refreshToken)
          : conn.encryptedRefreshToken;

        await store.upsertConnection({
          clientId: conn.clientId,
          appKey: conn.appKey,
          encryptedAccessToken: nextEncryptedAccess,
          encryptedRefreshToken: nextEncryptedRefresh,
          accessTokenExpiresAt: new Date(
            nowMs + tokenRes.expiresIn * 1000
          ).toISOString(),
          refreshTokenExpiresAt:
            tokenRes.refreshTokenExpiresIn !== null
              ? new Date(
                  nowMs + tokenRes.refreshTokenExpiresIn * 1000
                ).toISOString()
              : conn.refreshTokenExpiresAt,
          grantedScopes:
            tokenRes.scope.length > 0 ? tokenRes.scope : conn.grantedScopes,
          status: "connected",
          refreshedAt: new Date(nowMs).toISOString(),
        });

        refreshed += 1;
      } catch {
        // Never log token values; only log the connection identifier.
        console.error(
          `[cron:refresh-tokens] Failed to refresh LinkedIn (${appKey}) connection id=${conn.id}`
        );
        await store.markConnectionNeedsReconnect(conn.id);
        failed += 1;
      }
    }
  }

  return { checked, refreshed, failed };
}
