import { NextResponse } from "next/server";
import {
  DEFAULT_DRIVE_PATH_MAPPING,
  DEFAULT_DRIVE_WRITE_PIPELINE,
} from "../config/constants";
import {
  getDrivePublicMetadata,
  recordDriveAuditEvent,
  updateDrivePathsAndPipeline,
} from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/oauth.service";
import { DriveConnectorError, toErrorResponse } from "../utils/errors";
import { drivePathsUpdateSchema } from "../validators/drive.validator";

export async function getPathsController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const connector = await getDrivePublicMetadata(auth.orgId);

    return NextResponse.json({
      ok: true,
      pathMapping: connector?.pathMapping ?? DEFAULT_DRIVE_PATH_MAPPING,
      writePipeline: connector?.writePipeline ?? DEFAULT_DRIVE_WRITE_PIPELINE,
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
    const parsed = drivePathsUpdateSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid Drive subfolder or pipeline settings.";
      throw new DriveConnectorError("FOLDER_NOT_FOUND", 400, firstIssue);
    }

    if (!parsed.data.pathMapping && !parsed.data.writePipeline) {
      throw new DriveConnectorError(
        "FOLDER_NOT_FOUND",
        400,
        "Provide pathMapping or writePipeline to update."
      );
    }

    const updated = await updateDrivePathsAndPipeline(auth.orgId, {
      pathMapping: parsed.data.pathMapping,
      writePipeline: parsed.data.writePipeline,
    });

    await recordDriveAuditEvent({
      orgId: auth.orgId,
      action: "paths_update",
      status: "success",
      message: `Updated Drive subfolders (datePartitioning=${updated.pathMapping.datePartitioning}) and ${updated.writePipeline.fileFormat.toUpperCase()} pipeline.`,
      metadata: {
        datePartitioning: updated.pathMapping.datePartitioning,
        fileFormat: updated.writePipeline.fileFormat,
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
