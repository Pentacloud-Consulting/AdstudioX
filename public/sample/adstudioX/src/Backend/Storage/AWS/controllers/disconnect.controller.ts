import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { recordAwsAuditEvent } from "../services/audit.service";
import { evictS3ClientForOrg } from "../services/s3.service";
import {
  deleteAwsConnectorCredentials,
  getAwsPublicMetadata,
} from "../services/vault.service";
import { AwsConnectorError, toErrorResponse } from "../utils/errors";

export async function disconnectController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const existing = await getAwsPublicMetadata(auth.orgId);

    if (!existing) {
      throw new AwsConnectorError(
        "BUCKET_NOT_FOUND",
        404,
        "No active AWS S3 connector found to disconnect."
      );
    }

    evictS3ClientForOrg(auth.orgId);
    await deleteAwsConnectorCredentials(auth.orgId);

    await recordAwsAuditEvent({
      orgId: auth.orgId,
      action: "disconnect",
      status: "success",
      message: `Disconnected ${existing.maskedBucket} (${existing.region}) and deleted encrypted credentials.`,
      metadata: {
        maskedBucket: existing.maskedBucket,
        region: existing.region,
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
