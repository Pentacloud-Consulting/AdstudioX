import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { getPublicAppOrigin, getRequestOrigin } from "@/Backend/Config/env";
import { recordLinkedInAuditEvent } from "@/Backend/lib/linkedin/audit";
import { consumeLinkedInOAuthState } from "@/Backend/lib/linkedin/auth";
import { exchangeCodeForToken } from "@/Backend/lib/linkedin/client";
import { getAdministeredOrganizations } from "@/Backend/lib/linkedin/community";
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
  reason?: string
): NextResponse {
  const target = new URL("/dashboard?tab=linkedin", origin);
  target.searchParams.set("linkedin_community", status);
  if (reason) target.searchParams.set("reason", reason);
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
    appKey: "community",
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
    config = resolveLinkedInAppConfig("community", origin);
    apiVersion = requireLinkedInApiVersion(config);
  } catch (err) {
    safeLog("error", "linkedin.community.config_error", {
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
  } catch {
    safeLog("error", "linkedin.community.token_exchange_failed", { workspaceId });
    return redirectToDashboard(origin, "error", "token_exchange_failed");
  }

  let connectionId: string;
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
      appKey: "community",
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
    connectionId = connection.id;
  } catch (err) {
    safeLog("error", "linkedin.community.store_failed", {
      workspaceId,
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return redirectToDashboard(origin, "error", "store_failed");
  }

  try {
    const pages = await getAdministeredOrganizations(
      tokenRes.accessToken,
      apiVersion
    );
    await linkedInStore.replaceOrganizationPagesForConnection(
      connectionId,
      workspaceId,
      pages
    );
    await recordLinkedInAuditEvent({
      workspaceId,
      userId: ctx.userId,
      action: "connect",
      target: "community",
      metadata: { pageCount: pages.length },
    });
  } catch {
    return redirectToDashboard(origin, "error", "page_discovery_failed");
  }

  return redirectToDashboard(origin, "connected");
}
