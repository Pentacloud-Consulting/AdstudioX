import { NextResponse } from "next/server";
import { getGcpPublicMetadata } from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/auth.service";
import { refreshGcpHealthIfStale } from "../services/health.service";
import { getGcpSetupContextForOrg } from "../services/verification.service";
import { toErrorResponse } from "../utils/errors";

export async function statusController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get("refresh") === "true";

    const setupContext = await getGcpSetupContextForOrg(auth.orgId);
    const current = await getGcpPublicMetadata(auth.orgId);

    if (!current) {
      return NextResponse.json({
        ok: true,
        connected: false,
        connector: null,
        setupContext,
      });
    }

    const updated = await refreshGcpHealthIfStale(auth.orgId, forceRefresh);
    const connector = updated ?? current;

    return NextResponse.json({
      ok: true,
      connected: connector.status === "connected",
      connector,
      setupContext,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
