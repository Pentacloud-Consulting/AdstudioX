import crypto from "crypto";
import { NextResponse } from "next/server";
import { decryptToken, encryptToken } from "@/Backend/lib/crypto/tokens";
import { refreshAccessToken } from "@/Backend/lib/linkedin/client";
import { getLinkedInAppConfig } from "@/Backend/lib/linkedin/config";
import { linkedInStore, type LinkedInStore } from "@/Backend/lib/linkedin/store";

const LINKEDIN_REFRESH_AGE_DAYS = 45;

function verifyCronSecret(request: Request): { ok: boolean; status: number } {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    return { ok: false, status: 500 };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) {
    return { ok: false, status: 401 };
  }

  const provided = authHeader.slice(prefix.length).trim();
  const bufA = Buffer.from(expected, "utf8");
  const bufB = Buffer.from(provided, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, status: 401 };
  }

  return { ok: true, status: 200 };
}

export async function runLinkedInTokenRefresh(
  store: LinkedInStore = linkedInStore
): Promise<{ checked: number; refreshed: number; failed: number }> {
  const eligible = await store.findConnectionsEligibleForRefresh(
    "ads",
    LINKEDIN_REFRESH_AGE_DAYS
  );

  if (eligible.length === 0) {
    return { checked: 0, refreshed: 0, failed: 0 };
  }

  const config = getLinkedInAppConfig("ads");
  let refreshed = 0;
  let failed = 0;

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
        `[cron:refresh-tokens] Failed to refresh LinkedIn connection id=${conn.id}`
      );
      await store.markConnectionNeedsReconnect(conn.id);
      failed += 1;
    }
  }

  return { checked: eligible.length, refreshed, failed };
}

async function handleCron(request: Request) {
  const auth = verifyCronSecret(request);
  if (!auth.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          auth.status === 500
            ? "CRON_SECRET is not configured."
            : "Unauthorized.",
      },
      { status: auth.status }
    );
  }

  // TODO: Register Meta (Facebook/Instagram) 60-day token refresh here when Meta OAuth is added.
  const linkedin = await runLinkedInTokenRefresh();

  return NextResponse.json({
    ok: true,
    linkedin,
  });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
