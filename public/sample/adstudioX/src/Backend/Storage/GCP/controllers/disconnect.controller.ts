import { NextResponse } from "next/server";
import {
  deleteGcpConnectorCredentials,
  getGcpPublicMetadata,
  recordGcpAuditEvent,
} from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/auth.service";
import { evictGcsClientForOrg } from "../services/gcs.service";
import { GcpConnectorError, toErrorResponse } from "../utils/errors";

export async function disconnectController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const existing = await getGcpPublicMetadata(auth.orgId);

    if (!existing) {
      throw new GcpConnectorError(
        "BUCKET_NOT_FOUND",
        404,
        "No active Google Cloud Storage connector found to disconnect."
      );
    }

    evictGcsClientForOrg(auth.orgId);
    await deleteGcpConnectorCredentials(auth.orgId);

    await recordGcpAuditEvent({
      orgId: auth.orgId,
      action: "disconnect",
      status: "success",
      message: `Disconnected ${existing.maskedBucket} (${existing.location}) and deleted stored credentials.`,
      metadata: {
        maskedBucket: existing.maskedBucket,
        location: existing.location,
      },
    });

    return NextResponse.json({
      ok: true,
      disconnected: true,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
