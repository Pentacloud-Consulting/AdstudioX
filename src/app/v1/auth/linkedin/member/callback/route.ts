import { getRequestOrigin } from "@/Backend/Config/env";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { encryptToken } from "@/Backend/lib/crypto/tokens";
import {
  getAuthenticatedClientId,
  isSecureRequest,
  LINKEDIN_MEMBER_STATE_COOKIE_NAME,
  safeVerifyState,
} from "@/Backend/lib/linkedin/auth";
import { exchangeCodeForToken } from "@/Backend/lib/linkedin/client";
import { getMemberPersonUrn } from "@/Backend/lib/linkedin/community";
import {
  getLinkedInAppConfig,
  isLinkedInMemberEnabled,
} from "@/Backend/lib/linkedin/config";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

function redirectToDashboard(
  request: Request,
  status: "member_connected" | "member_error",
  reason?: string
): NextResponse {
  const target = new URL("/dashboard", getRequestOrigin(request));
  target.searchParams.set("linkedin", status);
  if (reason) {
    target.searchParams.set("reason", reason);
  }

  const response = NextResponse.redirect(target);
  response.cookies.set(LINKEDIN_MEMBER_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  if (!isLinkedInMemberEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        code: "feature_disabled",
        error: "Personal profile posting is currently disabled.",
      },
      { status: 403 }
    );
  }

  const clientId = await getAuthenticatedClientId();
  if (!clientId) {
    return NextResponse.redirect(
      new URL("/login?error=session_required", getRequestOrigin(request))
    );
  }

  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectToDashboard(request, "member_error", oauthError);
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(
    LINKEDIN_MEMBER_STATE_COOKIE_NAME
  )?.value;
  const providedState = url.searchParams.get("state");

  if (!safeVerifyState(expectedState, providedState)) {
    return redirectToDashboard(request, "member_error", "state_mismatch");
  }

  const code = url.searchParams.get("code");
  if (!code) {
    return redirectToDashboard(request, "member_error", "missing_code");
  }

  let config;
  try {
    config = getLinkedInAppConfig("member", getRequestOrigin(request));
  } catch (err) {
    console.error(
      "[linkedin-member] config_error:",
      err instanceof Error ? err.message : "Invalid configuration"
    );
    return redirectToDashboard(request, "member_error", "config_error");
  }

  let tokenRes;
  try {
    tokenRes = await exchangeCodeForToken(config, code);
  } catch {
    return redirectToDashboard(
      request,
      "member_error",
      "token_exchange_failed"
    );
  }

  let personUrn: string;
  try {
    personUrn = await getMemberPersonUrn(tokenRes.accessToken);
  } catch {
    return redirectToDashboard(request, "member_error", "userinfo_failed");
  }

  try {
    const encryptedAccessToken = encryptToken(tokenRes.accessToken);
    let encryptedRefreshToken: string | null = null;
    if (tokenRes.refreshToken) {
      encryptedRefreshToken = encryptToken(tokenRes.refreshToken);
    } else {
      console.warn(
        "[linkedin-member] No refresh_token returned during OAuth callback; storing null."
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

    await linkedInStore.upsertConnection({
      clientId,
      appKey: "member",
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiresAt,
      refreshTokenExpiresAt,
      grantedScopes,
      status: "connected",
      refreshedAt: null,
      personUrn,
    });
  } catch (err) {
    console.error(
      "[linkedin-member] store_failed:",
      err instanceof Error ? err.message : "Failed to save connection"
    );
    return redirectToDashboard(request, "member_error", "store_failed");
  }

  return redirectToDashboard(request, "member_connected");
}
