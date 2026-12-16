import { NextResponse } from "next/server";
import { evictClientByosDb } from "@/Backend/DB/clientByosDb";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { enforceRateLimit } from "../middleware/rateLimit.middleware";
import { recordAuditEvent } from "../services/audit.service";
import {
  evictClientForOrg,
  testTemporaryConnection,
} from "../services/connection.service";
import { saveEncryptedConnector } from "../services/vault.service";
import { MongoConnectorError, toErrorResponse } from "../utils/errors";
import { connectInputSchema } from "../validators/mongodb.validator";

export async function connectController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    enforceRateLimit(auth.orgId, "connect");

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = connectInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid connection payload.";
      throw new MongoConnectorError("INVALID_URI", 400, firstIssue);
    }

    const { uri, dbName, collectionMapping } = parsed.data;
    const probe = await testTemporaryConnection(uri, dbName);

    // Evict previous pooled connection before storing rotated credentials
    await evictClientForOrg(auth.orgId);
    await evictClientByosDb(auth.orgId);

    const connector = await saveEncryptedConnector({
      orgId: auth.orgId,
      uri,
      dbName,
      latencyMs: probe.latencyMs,
      collectionMapping,
    });

    await recordAuditEvent({
      orgId: auth.orgId,
      action: "connect",
      status: "success",
      message: `Encrypted BYOS MongoDB connector saved for ${connector.maskedHost} (db: ${connector.dbName}).`,
      latencyMs: probe.latencyMs,
      metadata: {
        maskedHost: connector.maskedHost,
        dbName: connector.dbName,
      },
    });

    return NextResponse.json({
      ok: true,
      connector,
      latencyMs: probe.latencyMs,
      savedUri: uri,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
