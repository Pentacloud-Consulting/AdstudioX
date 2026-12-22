import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/Backend/Config/env";
import {
  buildGoogleAuthUrl,
  enforceDriveRateLimit,
  requireAuthenticatedOrg,
} from "../services/oauth.service";
import { toErrorResponse } from "../utils/errors";

export async function authUrlController(
  request?: Request
): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    enforceDriveRateLimit(auth.orgId, "auth");

    const requestOrigin = request ? getRequestOrigin(request) : undefined;
    const url = await buildGoogleAuthUrl(auth.orgId, requestOrigin);
    return NextResponse.json({ ok: true, url });
  } catch (err) {
    return toErrorResponse(err);
  }
}
