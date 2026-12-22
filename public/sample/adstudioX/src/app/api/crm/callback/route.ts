import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/Backend/Config/env";
import {
  consumeCrmOAuthState,
  CrmServiceError,
  exchangeHubSpotCode,
  exchangeZohoCode,
  upsertCrmConnection,
} from "@/Backend/CRM";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getRequestOrigin(request);
  const returnBase = `${origin}/dashboard?tab=audiences`;

  const errorParam = url.searchParams.get("error");
  if (errorParam) {
    return NextResponse.redirect(
      `${returnBase}&crmError=${encodeURIComponent(errorParam)}`
    );
  }

  const code = url.searchParams.get("code")?.trim() || "";
  const state = url.searchParams.get("state")?.trim() || "";
  if (!code || !state) {
    return NextResponse.redirect(`${returnBase}&crmError=missing_code_or_state`);
  }

  const stored = await consumeCrmOAuthState(state);
  if (!stored) {
    return NextResponse.redirect(`${returnBase}&crmError=invalid_or_expired_state`);
  }

  try {
    if (stored.provider === "hubspot") {
      const tokens = await exchangeHubSpotCode({
        workspaceId: stored.workspaceId,
        code,
        redirectUri: stored.redirectUri,
      });
      await upsertCrmConnection({
        workspaceId: stored.workspaceId,
        provider: "hubspot",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        accessTokenExpiresAt: tokens.expiresAt,
        accountLabel: tokens.accountLabel,
        connectedByUserId: stored.userId,
      });
    } else {
      const tokens = await exchangeZohoCode({
        workspaceId: stored.workspaceId,
        code,
        redirectUri: stored.redirectUri,
        region: stored.region,
      });
      await upsertCrmConnection({
        workspaceId: stored.workspaceId,
        provider: "zoho",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        accessTokenExpiresAt: tokens.expiresAt,
        accountLabel: tokens.accountLabel,
        apiBaseUrl: tokens.apiBaseUrl,
        region: tokens.region,
        connectedByUserId: stored.userId,
      });
    }

    return NextResponse.redirect(
      `${returnBase}&crmConnected=${encodeURIComponent(stored.provider)}`
    );
  } catch (err) {
    const codeStr = err instanceof CrmServiceError ? err.code : "oauth_failed";
    return NextResponse.redirect(
      `${returnBase}&crmError=${encodeURIComponent(codeStr)}`
    );
  }
}

