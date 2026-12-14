import { getRequestOrigin } from "@/Backend/Config/env";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { encryptToken } from "@/Backend/lib/crypto/tokens";
import {
  getAuthenticatedClientId,
  isSecureRequest,
  LINKEDIN_COMMUNITY_STATE_COOKIE_NAME,
  safeVerifyState,
} from "@/Backend/lib/linkedin/auth";
import { exchangeCodeForToken } from "@/Backend/lib/linkedin/client";
import { getAdministeredOrganizations } from "@/Backend/lib/linkedin/community";
import {
  getLinkedInAppConfig,
  requireLinkedInApiVersion,
} from "@/Backend/lib/linkedin/config";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

function redirectToDashboard(
  request: Request,
  status: "community_connected" | "community_error",
  reason?: string
): NextResponse {
  const target = new URL("/dashboard", getRequestOrigin(request));
  target.searchParams.set("linkedin", status);
  if (reason) {
    target.searchParams.set("reason", reason);
  }

  const response = NextResponse.redirect(target);
  response.cookies.set(LINKEDIN_COMMUNITY_STATE_COOKIE_NAME, "", {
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
    return redirectToDashboard(request, "community_error", oauthError);
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(
    LINKEDIN_COMMUNITY_STATE_COOKIE_NAME
  )?.value;
  const providedState = url.searchParams.get("state");

  if (!safeVerifyState(expectedState, providedState)) {
    return redirectToDashboard(request, "community_error", "state_mismatch");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return redirectToDashboard(request, "community_error", "missing_code");
  }

  let config;
  let apiVersion: string;
  try {
    config = getLinkedInAppConfig("community", getRequestOrigin(request));
    apiVersion = requireLinkedInApiVersion(config);
  } catch (err) {
    console.error(
      "[linkedin-community] config_error:",
      err instanceof Error ? err.message : "Invalid configuration"
    );
    return redirectToDashboard(request, "community_error", "config_error");
  }

  let tokenRes;
  try {
    tokenRes = await exchangeCodeForToken(config, code);
  } catch {
    return redirectToDashboard(
      request,
      "community_error",
      "token_exchange_failed"
    );
  }

  let connectionId: string;
  try {
    const encryptedAccessToken = encryptToken(tokenRes.accessToken);
    let encryptedRefreshToken: string | null = null;
    if (tokenRes.refreshToken) {
      encryptedRefreshToken = encryptToken(tokenRes.refreshToken);
    } else {
      console.warn(
        "[linkedin-community] No refresh_token returned during OAuth callback; storing null."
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
      appKey: "community",
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      grantedScopes,
      status: "connected",
      refreshedAt: null,
    });
    connectionId = connection.id;
  } catch (err) {
    console.error(
      "[linkedin-community] store_failed:",
      err instanceof Error ? err.message : "Failed to save connection"
    );
    return redirectToDashboard(request, "community_error", "store_failed");
  }

  try {
    const pages = await getAdministeredOrganizations(
      tokenRes.accessToken,
      apiVersion
    );
    await linkedInStore.replaceOrganizationPagesForConnection(
      connectionId,
      clientId,
      pages
    );
  } catch {
    return redirectToDashboard(
      request,
      "community_error",
      "page_discovery_failed"
    );
  }

  return redirectToDashboard(request, "community_connected");
}
