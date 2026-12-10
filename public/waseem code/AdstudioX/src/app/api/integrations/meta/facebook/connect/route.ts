import { NextResponse } from "next/server";
import {
  requireWorkspaceSession,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { createOAuthAuthorizationUrl } from "@/Backend/Meta/oauth";
import { getRequestOrigin } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  try {
    const ctx = await requireWorkspaceSession();
    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
      platform: "facebook",
      requestOrigin: origin,
    });
    return NextResponse.redirect(authorizationUrl);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login", origin));
    }
    const msg =
      err instanceof Error ? err.message : "Unable to start Facebook OAuth.";
    const target = new URL("/dashboard", origin);
    target.searchParams.set("tab", "fb");
    target.searchParams.set("oauth_error", msg);
    return NextResponse.redirect(target);
  }
}

