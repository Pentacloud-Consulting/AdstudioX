import { NextResponse } from "next/server";
import { getDrivePublicMetadata } from "../models/connector.model";
import { refreshDriveHealthIfStale } from "../services/health.service";
import { requireAuthenticatedOrg } from "../services/oauth.service";
import { toErrorResponse } from "../utils/errors";

export async function statusController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get("refresh") === "true";

    const current = await getDrivePublicMetadata(auth.orgId);
    if (!current) {
      return NextResponse.json({
        ok: true,
        connected: false,
        connector: null,
      });
    }

    const updated = await refreshDriveHealthIfStale(auth.orgId, forceRefresh);
    const connector = updated ?? current;

    return NextResponse.json({
      ok: true,
      connected: connector.status === "connected",
      connector,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
