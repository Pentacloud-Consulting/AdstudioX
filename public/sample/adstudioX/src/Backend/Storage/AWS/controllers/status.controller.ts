import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { refreshAwsHealthIfStale } from "../services/health.service";
import {
  getAwsPublicMetadata,
  getSetupContextForOrg,
} from "../services/vault.service";
import { toErrorResponse } from "../utils/errors";

export async function statusController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const forceRefresh = url.searchParams.get("refresh") === "true";

    const setupContext = await getSetupContextForOrg(auth.orgId);
    const current = await getAwsPublicMetadata(auth.orgId);

    if (!current) {
      return NextResponse.json({
        ok: true,
        connected: false,
        connector: null,
        setupContext,
      });
    }

    const updated = await refreshAwsHealthIfStale(auth.orgId, forceRefresh);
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
