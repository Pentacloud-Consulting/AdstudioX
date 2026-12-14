import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/Backend/Config/env";
import { encryptToken } from "@/Backend/lib/crypto/tokens";
import {
  getAuthenticatedClientId,
  isSecureRequest,
  LINKEDIN_STATE_COOKIE_NAME,
  safeVerifyState,
} from "@/Backend/lib/linkedin/auth";
import { exchangeCodeForToken, getAdAccounts } from "@/Backend/lib/linkedin/client";
import {
  getLinkedInAppConfig,
  requireLinkedInApiVersion,
} from "@/Backend/lib/linkedin/config";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

function redirectToDashboard(
  request: Request,
  status: "connected" | "error",
  reason?: string,
  detail?: string
): NextResponse {
  const target = new URL("/dashboard?tab=linkedin", getRequestOrigin(request));
  target.searchParams.set("linkedin", status);
  if (reason) {
    target.searchParams.set("reason", reason);
  }
  if (detail) {
    target.searchParams.set("detail", detail.slice(0, 200));
  }

  const response = NextResponse.redirect(target);
  response.cookies.set(LINKEDIN_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const clientId = await getAuthenticatedClientId();
  if (!clientId) {
    return NextResponse.redirect(
      new URL("/login?error=session_required", getRequestOrigin(request))
    );
  }

  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectToDashboard(request, "error", oauthError);
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(LINKEDIN_STATE_COOKIE_NAME)?.value;
  const providedState = url.searchParams.get("state");

  if (!safeVerifyState(expectedState, providedState)) {
    return redirectToDashboard(request, "error", "state_mismatch");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return redirectToDashboard(request, "error", "missing_code");
  }

  let config;
  let apiVersion: string;
  try {
    config = getLinkedInAppConfig("ads", getRequestOrigin(request));
    apiVersion = requireLinkedInApiVersion(config);
  } catch (err) {
    console.error(
      "[linkedin-ads] config_error:",
      err instanceof Error ? err.name : "unknown"
    );
    return redirectToDashboard(request, "error", "config_error");
  }

  let tokenRes;
  try {
    tokenRes = await exchangeCodeForToken(config, code);
  } catch (err) {
    const detail = err instanceof Error ? err.message : undefined;
    console.error("[linkedin-ads] token_exchange_failed:", detail || "unknown");
    return redirectToDashboard(request, "error", "token_exchange_failed", detail);
  }

  let accounts: Awaited<ReturnType<typeof getAdAccounts>>;
  try {
    accounts = await getAdAccounts(tokenRes.accessToken, apiVersion);
  } catch (err) {
    const detail = err instanceof Error ? err.message : undefined;
    console.error("[linkedin-ads] ad_accounts_failed:", detail || "unknown");
    return redirectToDashboard(request, "error", "ad_accounts_failed", detail);
  }

  let connectionId: string;
  try {
    const encryptedAccessToken = encryptToken(tokenRes.accessToken);

    let encryptedRefreshToken: string | null = null;
    if (tokenRes.refreshToken) {
      encryptedRefreshToken = encryptToken(tokenRes.refreshToken);
    } else {
      console.warn(
        "[linkedin-ads] No refresh_token returned during OAuth callback; storing null."
      );
    }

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
      clientId,
      appKey: "ads",
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      grantedScopes,
      status: "connected",
      refreshedAt: null,
    });
    connectionId = connection.id;
    await linkedInStore.replaceAdAccountsForConnection(
      connectionId,
      clientId,
      accounts
    );
  } catch (err) {
    console.error(
      "[linkedin-ads] store_failed:",
      err instanceof Error ? err.name : "unknown"
    );
    return redirectToDashboard(request, "error", "store_failed");
  }

  return redirectToDashboard(request, "connected");
}
