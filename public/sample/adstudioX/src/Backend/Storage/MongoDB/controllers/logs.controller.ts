import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { listAuditEvents } from "../services/audit.service";
import { MongoConnectorError, toErrorResponse } from "../utils/errors";
import { logsQuerySchema } from "../validators/mongodb.validator";

export async function logsController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const parsed = logsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? "1",
      limit: url.searchParams.get("limit") ?? "10",
    });

    if (!parsed.success) {
      throw new MongoConnectorError(
        "INVALID_URI",
        400,
        "Invalid pagination parameters."
      );
    }

    const result = await listAuditEvents(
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
