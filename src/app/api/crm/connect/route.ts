import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin } from "@/Backend/Config/env";
import {
  buildHubSpotAuthUrl,
  buildZohoAuthUrl,
  createCrmOAuthState,
  CrmServiceError,
  resolveHubSpotConfig,
  resolveZohoConfig,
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
    const region = url.searchParams.get("region")?.toLowerCase() || "in";

    const redirectUri =
      provider === "hubspot"
        ? resolveHubSpotConfig(origin).redirectUri
        : resolveZohoConfig(origin, region).redirectUri;

    const state = await createCrmOAuthState({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      provider,
      redirectUri,
      region: provider === "zoho" ? region : undefined,
    });

    const authUrl =
      provider === "hubspot"
        ? buildHubSpotAuthUrl(state, origin)
        : buildZohoAuthUrl(state, origin, region);

    return NextResponse.redirect(authUrl);
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.connect.get");
  }
}

