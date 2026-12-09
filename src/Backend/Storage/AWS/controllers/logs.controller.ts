import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { listAwsAuditEvents } from "../services/audit.service";
import { AwsConnectorError, toErrorResponse } from "../utils/errors";
import { logsQuerySchema } from "../validators/aws.validator";

export async function logsController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const url = new URL(request.url);
    const parsed = logsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? "1",
      limit: url.searchParams.get("limit") ?? "10",
    });

    if (!parsed.success) {
      throw new AwsConnectorError(
        "INVALID_INPUT",
        400,
        "Invalid pagination parameters."
      );
    }

    const result = await listAwsAuditEvents(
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
