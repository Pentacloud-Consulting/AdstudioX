import { NextResponse } from "next/server";
import {
  DEFAULT_PATH_MAPPING,
  DEFAULT_WRITE_PIPELINE,
} from "../config/constants";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { recordAwsAuditEvent } from "../services/audit.service";
import {
  getAwsPublicMetadata,
  updateAwsPathsAndPipeline,
} from "../services/vault.service";
import { AwsConnectorError, toErrorResponse } from "../utils/errors";
import { pathsUpdateSchema } from "../validators/aws.validator";

export async function getPathsController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const connector = await getAwsPublicMetadata(auth.orgId);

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
    const parsed = pathsUpdateSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid path mapping or write pipeline payload.";
      throw new AwsConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    if (!parsed.data.pathMapping && !parsed.data.writePipeline) {
      throw new AwsConnectorError(
        "INVALID_INPUT",
        400,
        "Provide pathMapping or writePipeline to update."
      );
    }

    const updated = await updateAwsPathsAndPipeline(auth.orgId, {
      pathMapping: parsed.data.pathMapping,
      writePipeline: parsed.data.writePipeline,
    });

    await recordAwsAuditEvent({
      orgId: auth.orgId,
      action: "paths_update",
      status: "success",
      message: `Updated S3 key prefixes (${updated.pathMapping.basePrefix}) and ${updated.writePipeline.sseMode} write pipeline.`,
      metadata: {
        basePrefix: updated.pathMapping.basePrefix,
        fileFormat: updated.writePipeline.fileFormat,
        sseMode: updated.writePipeline.sseMode,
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
