import { NextResponse } from "next/server";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { enforceRateLimit } from "../middleware/rateLimit.middleware";
import { recordAuditEvent } from "../services/audit.service";
import { testTemporaryConnection } from "../services/connection.service";
import {
  getDecryptedCredentialsInMemory,
  recordHealthResult,
} from "../services/vault.service";
import {
  MongoConnectorError,
  mapDriverError,
  toErrorResponse,
} from "../utils/errors";
import { testInputSchema } from "../validators/mongodb.validator";

export async function testController(request: Request): Promise<NextResponse> {
  let orgIdForAudit: string | null = null;
  let testingSaved = false;

  try {
    const auth = await requireAuthenticatedOrg();
    orgIdForAudit = auth.orgId;
    enforceRateLimit(auth.orgId, "test");

    const rawBody: unknown = await request.json().catch(() => ({}));
    const parsed = testInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid test payload.";
      throw new MongoConnectorError("INVALID_URI", 400, firstIssue);
    }

    let uriToTest = parsed.data.uri;
    let dbToTest = parsed.data.dbName;

    if (!uriToTest) {
      const saved = await getDecryptedCredentialsInMemory(auth.orgId);
      uriToTest = saved.uri;
      dbToTest = dbToTest ?? saved.dbName;
      testingSaved = true;
    } else if (!dbToTest) {
      throw new MongoConnectorError(
        "INVALID_URI",
        400,
        "Database name is required when testing a connection URI."
      );
    }

    const result = await testTemporaryConnection(uriToTest, dbToTest);

    if (testingSaved) {
      await recordHealthResult(auth.orgId, {
        status: "connected",
        lastLatencyMs: result.latencyMs,
        lastError: null,
      });
    }

    await recordAuditEvent({
      orgId: auth.orgId,
      action: "test",
      status: "success",
      message: `Connection ping succeeded for ${result.maskedHost} (${dbToTest}).`,
      latencyMs: result.latencyMs,
      metadata: {
        maskedHost: result.maskedHost,
        dbName: dbToTest,
      },
    });

    return NextResponse.json({
      ok: true,
      latencyMs: result.latencyMs,
      maskedHost: result.maskedHost,
    });
  } catch (err) {
    if (orgIdForAudit) {
      const mapped = mapDriverError(err);
      if (mapped.code !== "RATE_LIMITED") {
        if (testingSaved) {
          await recordHealthResult(orgIdForAudit, {
            status: "error",
            lastLatencyMs: null,
            lastError: mapped.safeMessage,
          }).catch(() => {});
        }
        await recordAuditEvent({
          orgId: orgIdForAudit,
          action: "test",
          status: "failed",
          message: `Connection test failed: ${mapped.safeMessage}`,
          metadata: { errorCode: mapped.code },
        }).catch(() => {});
      }
    }
    return toErrorResponse(err);
  }
}
