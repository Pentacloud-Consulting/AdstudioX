import { NextResponse } from "next/server";
import { evictClientByosDb } from "@/Backend/DB/clientByosDb";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { recordAuditEvent } from "../services/audit.service";
import { evictClientForOrg } from "../services/connection.service";
import {
  deleteConnectorCredentials,
  getPublicMetadata,
} from "../services/vault.service";
import { MongoConnectorError, toErrorResponse } from "../utils/errors";

export async function disconnectController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const existing = await getPublicMetadata(auth.orgId);

    if (!existing) {
      throw new MongoConnectorError(
        "NOT_FOUND",
        404,
        "No active MongoDB connector found to disconnect."
      );
    }

    await evictClientForOrg(auth.orgId);
    await evictClientByosDb(auth.orgId);
    await deleteConnectorCredentials(auth.orgId);

    await recordAuditEvent({
      orgId: auth.orgId,
      action: "disconnect",
      status: "success",
      message: `Disconnected ${existing.maskedHost} (${existing.dbName}) and wiped encrypted vault credentials.`,
      metadata: {
        maskedHost: existing.maskedHost,
        dbName: existing.dbName,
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
