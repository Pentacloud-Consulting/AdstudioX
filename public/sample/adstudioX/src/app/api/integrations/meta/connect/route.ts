import { NextResponse } from "next/server";
import {
  requireWorkspaceSession,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { createOAuthAuthorizationUrl } from "@/Backend/Meta/oauth";
import { getRequestOrigin } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const url = new URL(request.url);
  const forceReauth =
    url.searchParams.get("switch") === "1" ||
    url.searchParams.get("reauth") === "1";
  const includeAdsScopes = url.searchParams.get("ads") === "1";

  try {
    const ctx = await requireWorkspaceSession();
    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
      platform: "meta",
      requestOrigin: origin,
      forceReauth,
      includeAdsScopes,
    });
    return NextResponse.redirect(authorizationUrl);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login", origin));
    }
    const msg =
      err instanceof Error ? err.message : "Unable to start Meta OAuth.";
    const target = new URL("/dashboard", origin);
    target.searchParams.set("tab", "meta");
    target.searchParams.set("oauth_error", msg);
    return NextResponse.redirect(target);
  }
}
