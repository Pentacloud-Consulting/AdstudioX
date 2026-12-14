import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getAuthenticatedClientId,
  isSecureRequest,
  LINKEDIN_STATE_COOKIE_NAME,
  LINKEDIN_STATE_TTL_SECONDS,
} from "@/Backend/lib/linkedin/auth";
import { buildLinkedInAuthorizationUrl } from "@/Backend/lib/linkedin/client";
import { getRequestOrigin } from "@/Backend/Config/env";
import { getLinkedInAppConfig } from "@/Backend/lib/linkedin/config";

export async function GET(request: Request) {
  const clientId = await getAuthenticatedClientId();
  if (!clientId) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  try {
    const requestOrigin = getRequestOrigin(request);
    const config = getLinkedInAppConfig("ads", requestOrigin);
    const state = crypto.randomBytes(32).toString("base64url");
    const authUrl = buildLinkedInAuthorizationUrl(config, state);

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(LINKEDIN_STATE_COOKIE_NAME, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: LINKEDIN_STATE_TTL_SECONDS,
    });

    return response;
  } catch (err) {
    console.error(
      "[linkedin-ads] Failed to initialize OAuth connect:",
      err instanceof Error ? err.name : "unknown"
    );
    const target = new URL("/dashboard?tab=linkedin", getRequestOrigin(request));
    target.searchParams.set("linkedin", "error");
    target.searchParams.set("reason", "oauth_not_configured");
    return NextResponse.redirect(target);
  }
}
