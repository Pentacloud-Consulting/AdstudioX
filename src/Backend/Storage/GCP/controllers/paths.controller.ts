import { NextResponse } from "next/server";
import {
  DEFAULT_PATH_MAPPING,
  DEFAULT_WRITE_PIPELINE,
} from "../config/constants";
import {
  getGcpPublicMetadata,
  recordGcpAuditEvent,
  updateGcpPathsAndPipeline,
} from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/auth.service";
import { GcpConnectorError, toErrorResponse } from "../utils/errors";
import { gcpPathsUpdateSchema } from "../validators/gcp.validator";

export async function getPathsController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const connector = await getGcpPublicMetadata(auth.orgId);

    return NextResponse.json({
      ok: true,
      pathMapping: connector?.pathMapping ?? DEFAULT_PATH_MAPPING,
      writePipeline: connector?.writePipeline ?? DEFAULT_WRITE_PIPELINE,
      configured: Boolean(connector),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function updatePathsController(
  request: Request
): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = gcpPathsUpdateSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid GCP path mapping or write settings payload.";
      throw new GcpConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    if (!parsed.data.pathMapping && !parsed.data.writePipeline) {
      throw new GcpConnectorError(
        "INVALID_INPUT",
        400,
        "Provide pathMapping or writePipeline to update."
      );
    }

    const updated = await updateGcpPathsAndPipeline(auth.orgId, {
      pathMapping: parsed.data.pathMapping,
      writePipeline: parsed.data.writePipeline,
    });

    await recordGcpAuditEvent({
      orgId: auth.orgId,
      action: "paths_update",
      status: "success",
      message: `Updated GCS prefixes (${updated.pathMapping.basePrefix}) and ${updated.writePipeline.encryptionMode} pipeline.`,
      metadata: {
        basePrefix: updated.pathMapping.basePrefix,
        fileFormat: updated.writePipeline.fileFormat,
        encryptionMode: updated.writePipeline.encryptionMode,
      },
    });

    return NextResponse.json({
      ok: true,
      pathMapping: updated.pathMapping,
      writePipeline: updated.writePipeline,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
