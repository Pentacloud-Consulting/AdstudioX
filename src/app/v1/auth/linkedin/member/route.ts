import { getRequestOrigin } from "@/Backend/Config/env";
import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getAuthenticatedClientId,
  isSecureRequest,
  LINKEDIN_MEMBER_STATE_COOKIE_NAME,
  LINKEDIN_STATE_TTL_SECONDS,
} from "@/Backend/lib/linkedin/auth";
import { buildLinkedInAuthorizationUrl } from "@/Backend/lib/linkedin/client";
import {
  getLinkedInAppConfig,
  isLinkedInMemberEnabled,
} from "@/Backend/lib/linkedin/config";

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
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  try {
    const config = getLinkedInAppConfig("member", getRequestOrigin(request));
    const state = crypto.randomBytes(32).toString("base64url");
    const authUrl = buildLinkedInAuthorizationUrl(config, state);

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(LINKEDIN_MEMBER_STATE_COOKIE_NAME, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: LINKEDIN_STATE_TTL_SECONDS,
    });

    return response;
  } catch (err) {
    console.error("[linkedin-member] Failed to initialize OAuth connect:", err);
    return NextResponse.json(
      { ok: false, error: "LinkedIn My profile OAuth is not configured." },
      { status: 500 }
    );
  }
}
