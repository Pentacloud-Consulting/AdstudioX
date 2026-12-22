import { NextResponse } from "next/server";
import {
  requireWorkspaceSession,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { handleUnifiedMetaOAuthCallback } from "@/Backend/Meta/oauth";
import { getRequestOrigin } from "@/Backend/Meta/httpError";
import { safeLog } from "@/Backend/Security/logger";

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const url = new URL(request.url);
  const target = new URL("/dashboard", origin);
  target.searchParams.set("tab", "meta");

  const oauthError =
    url.searchParams.get("error_description") ||
    url.searchParams.get("error_reason") ||
    url.searchParams.get("error");

  if (oauthError) {
    target.searchParams.set(
      "oauth_error",
      oauthError === "access_denied"
        ? "Meta authorization was cancelled."
        : oauthError
    );
    return NextResponse.redirect(target);
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code || !state) {
    target.searchParams.set(
      "oauth_error",
      "Missing authorization code or state from Meta callback."
    );
    return NextResponse.redirect(target);
  }

  try {
    const ctx = await requireWorkspaceSession();
    const result = await handleUnifiedMetaOAuthCallback({
      code,
      rawState: state,
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
      requestOrigin: origin,
    });

    target.searchParams.set("connected", "1");
    target.searchParams.set("fb_synced", String(result.connectedFacebookCount));
    target.searchParams.set("ig_synced", String(result.connectedInstagramCount));
    return NextResponse.redirect(target);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.redirect(new URL("/login", origin));
    }
    const msg =
      err instanceof Error ? err.message : "Meta OAuth connection failed.";
    safeLog("warn", "meta.unified.callback.error", { message: msg });
    target.searchParams.set("oauth_error", msg);
    return NextResponse.redirect(target);
  }
}

