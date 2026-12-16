import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { getPublicAppOrigin, getRequestOrigin } from "@/Backend/Config/env";
import { recordLinkedInAuditEvent } from "@/Backend/lib/linkedin/audit";
import {
  consumeLinkedInOAuthState,
  resolvePostAdsConnectRedirect,
} from "@/Backend/lib/linkedin/auth";
import { exchangeCodeForToken, getAdAccounts } from "@/Backend/lib/linkedin/client";
import {
  requireLinkedInApiVersion,
  resolveLinkedInAppConfig,
} from "@/Backend/lib/linkedin/config";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import { encryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";

function redirectToDashboard(
  origin: string,
  status: "connected" | "error",
  reason?: string,
  detail?: string
): NextResponse {
  const target = new URL("/dashboard?tab=linkedin", origin);
  target.searchParams.set("linkedin", status);
  if (reason) target.searchParams.set("reason", reason);
  if (detail) target.searchParams.set("detail", detail.slice(0, 200));
  return NextResponse.redirect(target);
}

export async function GET(request: Request) {
  const origin = getPublicAppOrigin(getRequestOrigin(request));

  let ctx;
  let workspaceId: string;
  try {
    const context = await requireLinkedInContext();
    ctx = context.ctx;
    workspaceId = context.workspaceId;
    assertCan(ctx, "connect");
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login?error=session_required", origin));
    }
    if (err instanceof ForbiddenError) {
      return redirectToDashboard(origin, "error", "forbidden");
    }
    return redirectToDashboard(origin, "error", "database_not_configured");
  }

  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectToDashboard(origin, "error", oauthError);
  }

  const providedState = url.searchParams.get("state");
  if (!providedState) {
    return redirectToDashboard(origin, "error", "state_mismatch");
  }

  const stateRecord = await consumeLinkedInOAuthState({
    rawState: providedState,
    workspaceId,
    userId: ctx.userId,
    appKey: "ads",
  });
  if (!stateRecord) {
    return redirectToDashboard(origin, "error", "state_mismatch");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return redirectToDashboard(origin, "error", "missing_code");
  }

  let config;
  let apiVersion: string;
  try {
    config = resolveLinkedInAppConfig("ads", origin);
    apiVersion = requireLinkedInApiVersion(config);
  } catch (err) {
    safeLog("error", "linkedin.ads.config_error", {
      workspaceId,
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return redirectToDashboard(origin, "error", "config_error");
  }

  let tokenRes;
  try {
    tokenRes = await exchangeCodeForToken(
      { ...config, redirectUri: stateRecord.redirectUri },
      code
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : undefined;
    safeLog("error", "linkedin.ads.token_exchange_failed", { workspaceId });
    return redirectToDashboard(origin, "error", "token_exchange_failed", detail);
  }

  let accounts: Awaited<ReturnType<typeof getAdAccounts>>;
  try {
    accounts = await getAdAccounts(tokenRes.accessToken, apiVersion);
  } catch (err) {
    const detail = err instanceof Error ? err.message : undefined;
    safeLog("error", "linkedin.ads.ad_accounts_failed", { workspaceId });
    return redirectToDashboard(origin, "error", "ad_accounts_failed", detail);
  }

  try {
    const encryptedAccessToken = encryptSecret(tokenRes.accessToken);
    const encryptedRefreshToken = tokenRes.refreshToken
      ? encryptSecret(tokenRes.refreshToken)
      : null;

    const nowMs = Date.now();
    const accessTokenExpiresAt = new Date(
      nowMs + tokenRes.expiresIn * 1000
    ).toISOString();
    const refreshTokenExpiresAt =
      tokenRes.refreshTokenExpiresIn !== null
        ? new Date(nowMs + tokenRes.refreshTokenExpiresIn * 1000).toISOString()
        : null;

    const grantedScopes =
      tokenRes.scope.length > 0
        ? tokenRes.scope
        : config.scopes.split(/[\s,]+/).filter(Boolean);

    const connection = await linkedInStore.upsertConnection({
      workspaceId,
      appKey: "ads",
      connectedByUserId: ctx.userId,
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      grantedScopes,
      status: "connected",
      lastError: null,
      // Token issue time: the cron refreshes 45 days after this.
      refreshedAt: new Date(nowMs).toISOString(),
    });
    await linkedInStore.replaceAdAccountsForConnection(
      connection.id,
      workspaceId,
      accounts
    );
    await recordLinkedInAuditEvent({
      workspaceId,
      userId: ctx.userId,
      action: "connect",
      target: "ads",
      metadata: { adAccountCount: accounts.length },
    });
  } catch (err) {
    safeLog("error", "linkedin.ads.store_failed", {
      workspaceId,
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return redirectToDashboard(origin, "error", "store_failed");
  }

  if (stateRecord.nextFlag === "community") {
    return NextResponse.redirect(
      new URL(resolvePostAdsConnectRedirect(stateRecord.nextFlag), origin)
    );
  }

  return redirectToDashboard(origin, "connected");
}
