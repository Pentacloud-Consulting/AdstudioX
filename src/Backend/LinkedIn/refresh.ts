import { decryptSecret, encryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";
import { refreshAccessToken } from "./client";
import { resolveLinkedInAppConfig, type LinkedInAppKey } from "./config";
import { linkedInStore, type LinkedInStore } from "./store";

export const LINKEDIN_REFRESH_AGE_DAYS = 45;
export const LINKEDIN_REFRESH_BATCH_LIMIT = 25;
export const LINKEDIN_REFRESH_LOCK_MS = 5 * 60 * 1000;

export async function runLinkedInTokenRefresh(
  store: LinkedInStore = linkedInStore,
  options?: {
    batchLimit?: number;
    minAgeDays?: number;
    now?: Date;
  }
): Promise<{ checked: number; refreshed: number; failed: number; skippedLocked: number }> {
  const appKeys: readonly LinkedInAppKey[] = ["ads", "community", "member"];
  const batchLimit = options?.batchLimit ?? LINKEDIN_REFRESH_BATCH_LIMIT;
  const minAgeDays = options?.minAgeDays ?? LINKEDIN_REFRESH_AGE_DAYS;
  const now = options?.now ?? new Date();

  let checked = 0;
  let refreshed = 0;
  let failed = 0;
  let skippedLocked = 0;
  let remaining = batchLimit;

  for (const appKey of appKeys) {
    if (remaining <= 0) break;

    const eligible = await store.findConnectionsEligibleForRefresh(
      appKey,
      minAgeDays,
      now,
      remaining
    );
    if (eligible.length === 0) continue;

    let config;
    try {
      config = resolveLinkedInAppConfig(appKey);
    } catch {
      // App credentials for this appKey may not be configured in this environment.
      continue;
    }

    for (const conn of eligible) {
      if (remaining <= 0) break;

      if (store.claimConnectionForRefresh) {
        const claimed = await store.claimConnectionForRefresh(
          conn.id,
          LINKEDIN_REFRESH_LOCK_MS,
          now
        );
        if (!claimed) {
          skippedLocked += 1;
          continue;
        }
      }

      checked += 1;
      remaining -= 1;

      try {
        if (!conn.encryptedRefreshToken) {
          if (store.releaseConnectionRefreshLock) {
            await store.releaseConnectionRefreshLock(conn.id);
          }
          continue;
        }

        const plainRefreshToken = decryptSecret(conn.encryptedRefreshToken);
        const tokenRes = await refreshAccessToken(config, plainRefreshToken);

        const nowMs = Date.now();
        const nextEncryptedAccess = encryptSecret(tokenRes.accessToken);
        const nextEncryptedRefresh = tokenRes.refreshToken
          ? encryptSecret(tokenRes.refreshToken)
          : conn.encryptedRefreshToken;

        await store.upsertConnection({
          workspaceId: conn.workspaceId,
          appKey: conn.appKey,
          connectedByUserId: conn.connectedByUserId,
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
          lastError: null,
          refreshedAt: new Date(nowMs).toISOString(),
        });

        refreshed += 1;
      } catch (err) {
        safeLog("error", "linkedin.token_refresh.failed", {
          connectionId: conn.id,
          workspaceId: conn.workspaceId,
          appKey,
          errorCode: err instanceof Error ? err.name : "unknown",
        });
        await store.markConnectionNeedsReconnect(
          conn.id,
          "Token refresh failed. Please reconnect LinkedIn."
        );
        failed += 1;
      }
    }
  }

  return { checked, refreshed, failed, skippedLocked };
}
