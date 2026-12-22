import { NextResponse } from "next/server";
import { listDriveAuditEvents } from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/oauth.service";
import { DriveConnectorError, toErrorResponse } from "../utils/errors";
import { driveLogsQuerySchema } from "../validators/drive.validator";

export async function logsController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const parsed = driveLogsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? "1",
      limit: url.searchParams.get("limit") ?? "10",
    });

    if (!parsed.success) {
      throw new DriveConnectorError(
        "FOLDER_NOT_FOUND",
        400,
        "Invalid pagination parameters."
      );
    }

    const result = await listDriveAuditEvents(
      auth.orgId,
      parsed.data.page,
      parsed.data.limit
    );

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
