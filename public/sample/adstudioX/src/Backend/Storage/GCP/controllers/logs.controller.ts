import { NextResponse } from "next/server";
import { listGcpAuditEvents } from "../models/connector.model";
import { requireAuthenticatedOrg } from "../services/auth.service";
import { GcpConnectorError, toErrorResponse } from "../utils/errors";
import { gcpLogsQuerySchema } from "../validators/gcp.validator";

export async function logsController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const parsed = gcpLogsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? "1",
      limit: url.searchParams.get("limit") ?? "10",
    });

    if (!parsed.success) {
      throw new GcpConnectorError(
        "INVALID_INPUT",
        400,
        "Invalid pagination parameters."
      );
    }

    const result = await listGcpAuditEvents(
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
