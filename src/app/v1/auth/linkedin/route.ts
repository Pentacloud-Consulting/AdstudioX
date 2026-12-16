import { NextResponse } from "next/server";
import { getPublicAppOrigin, getRequestOrigin } from "@/Backend/Config/env";
import { createLinkedInOAuthState } from "@/Backend/lib/linkedin/auth";
import { buildLinkedInAuthorizationUrl } from "@/Backend/lib/linkedin/client";
import { resolveLinkedInAppConfig } from "@/Backend/lib/linkedin/config";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import { safeLog } from "@/Backend/Security/logger";

export async function GET(request: Request) {
  const origin = getPublicAppOrigin(getRequestOrigin(request));
  const url = new URL(request.url);
  const nextFlag = url.searchParams.get("next");

  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "connect");

    const config = resolveLinkedInAppConfig("ads", origin);
    const state = await createLinkedInOAuthState({
      workspaceId,
      userId: ctx.userId,
      appKey: "ads",
      redirectUri: config.redirectUri,
      nextFlag,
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

    safeLog("error", "linkedin.ads.oauth_init_failed", {
      errorName: err instanceof Error ? err.name : "unknown",
    });
    const target = new URL("/dashboard?tab=linkedin", origin);
    target.searchParams.set("linkedin", "error");
    target.searchParams.set("reason", "oauth_not_configured");
    return NextResponse.redirect(target);
  }
}
