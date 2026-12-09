import { NextResponse } from "next/server";
import {
  buildGoogleAuthUrl,
  enforceDriveRateLimit,
  requireAuthenticatedOrg,
} from "../services/oauth.service";
import { toErrorResponse } from "../utils/errors";

export async function authUrlController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    enforceDriveRateLimit(auth.orgId, "auth");

    const url = await buildGoogleAuthUrl(auth.orgId);
    return NextResponse.json({ ok: true, url });
  } catch (err) {
    return toErrorResponse(err);
  }
}
