import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { refreshHealthIfStale } from "../services/health.service";
import { getPublicMetadata } from "../services/vault.service";
import { toErrorResponse } from "../utils/errors";

export async function statusController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get("refresh") === "true";

    const current = await getPublicMetadata(auth.orgId);
    if (!current) {
      return NextResponse.json({
        ok: true,
        connected: false,
        connector: null,
      });
    }

    const updated = await refreshHealthIfStale(auth.orgId, forceRefresh);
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
