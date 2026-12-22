import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin } from "@/Backend/Config/env";
import {
  buildWorkspaceHubSpotAuthUrl,
  buildWorkspaceZohoAuthUrl,
  createCrmOAuthState,
  CrmServiceError,
  resolveWorkspaceHubSpotConfig,
  resolveWorkspaceZohoConfig,
  type CrmProvider,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const providerRaw = url.searchParams.get("provider")?.toLowerCase();
    const provider: CrmProvider | null =
      providerRaw === "hubspot" || providerRaw === "zoho" ? providerRaw : null;
    if (!provider) {
      return NextResponse.json(
        { ok: false, error: "Invalid provider (expected hubspot or zoho)." },
        { status: 400 }
      );
    }

    const origin = getRequestOrigin(request);
    const requestedRegion = url.searchParams.get("region")?.toLowerCase() || undefined;

    if (provider === "hubspot") {
      const cfg = await resolveWorkspaceHubSpotConfig(ctx.workspaceId, origin);
      const state = await createCrmOAuthState({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        provider: "hubspot",
        redirectUri: cfg.redirectUri,
      });
      const { authUrl } = await buildWorkspaceHubSpotAuthUrl(
        ctx.workspaceId,
        state,
        origin
      );
      return NextResponse.redirect(authUrl);
    }

    const zohoCfg = await resolveWorkspaceZohoConfig(
      ctx.workspaceId,
      origin,
      requestedRegion
    );
    const state = await createCrmOAuthState({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      provider: "zoho",
      redirectUri: zohoCfg.redirectUri,
      region: zohoCfg.region,
    });
    const { authUrl } = await buildWorkspaceZohoAuthUrl(
      ctx.workspaceId,
      state,
      origin,
      zohoCfg.region
    );
    return NextResponse.redirect(authUrl);
  } catch (err) {
    if (err instanceof CrmServiceError) {
      const url = new URL(request.url);
      const origin = getRequestOrigin(request);
      return NextResponse.redirect(
        `${origin}/dashboard?tab=audiences&crmError=${encodeURIComponent(
          err.message
        )}&crmProvider=${encodeURIComponent(
          url.searchParams.get("provider") || ""
        )}`
      );
    }
    return handleApiError(err, "crm.connect.get");
  }
}

