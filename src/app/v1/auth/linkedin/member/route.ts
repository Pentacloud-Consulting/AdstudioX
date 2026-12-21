import { NextResponse } from "next/server";
import { getPublicAppOrigin, getRequestOrigin } from "@/Backend/Config/env";
import { createLinkedInOAuthState } from "@/Backend/LinkedIn/auth";
import { buildLinkedInAuthorizationUrl } from "@/Backend/LinkedIn/client";
import {
  isLinkedInMemberEnabled,
  resolveLinkedInAppConfig,
} from "@/Backend/LinkedIn/config";
import { requireLinkedInContext } from "@/Backend/LinkedIn/context";
import { assertCan } from "@/Backend/LinkedIn/policy";
import { linkedInRouteError } from "@/Backend/LinkedIn/route-utils";
import { safeLog } from "@/Backend/Security/logger";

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

  const origin = getPublicAppOrigin(getRequestOrigin(request));

  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "connect");

    const config = resolveLinkedInAppConfig("member", origin);
    const state = await createLinkedInOAuthState({
      workspaceId,
      userId: ctx.userId,
      appKey: "member",
      redirectUri: config.redirectUri,
    });
    const authUrl = buildLinkedInAuthorizationUrl(config, state);
    return NextResponse.redirect(authUrl);
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "UnauthorizedError" ||
        err.name === "ForbiddenError" ||
        err.name === "DatabaseConfigurationError")
    ) {
      return linkedInRouteError(err);
    }

    safeLog("error", "linkedin.member.oauth_init_failed", {
      errorName: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json(
      {
        ok: false,
        error: "LinkedIn personal profile connection is not configured.",
      },
      { status: 500 }
    );
  }
}
