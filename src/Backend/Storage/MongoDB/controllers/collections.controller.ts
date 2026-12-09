import { NextResponse } from "next/server";
import {
  DEFAULT_COLLECTION_MAPPING,
  DEFAULT_WRITE_SETTINGS,
} from "../config/constants";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { recordAuditEvent } from "../services/audit.service";
import {
  getPublicMetadata,
  updateCollectionAndWriteConfig,
} from "../services/vault.service";
import { MongoConnectorError, toErrorResponse } from "../utils/errors";
import { collectionsUpdateSchema } from "../validators/mongodb.validator";

export async function getCollectionsController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const connector = await getPublicMetadata(auth.orgId);

    return NextResponse.json({
      ok: true,
      collectionMapping:
        connector?.collectionMapping ?? DEFAULT_COLLECTION_MAPPING,
      writeSettings: connector?.writeSettings ?? DEFAULT_WRITE_SETTINGS,
      configured: Boolean(connector),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function updateCollectionsController(
  request: Request
): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = collectionsUpdateSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid collections or write settings payload.";
      throw new MongoConnectorError("INVALID_URI", 400, firstIssue);
    }

    if (!parsed.data.collectionMapping && !parsed.data.writeSettings) {
      throw new MongoConnectorError(
        "INVALID_URI",
        400,
        "Provide collectionMapping or writeSettings to update."
      );
    }

    const updated = await updateCollectionAndWriteConfig(auth.orgId, {
      collectionMapping: parsed.data.collectionMapping,
      writeSettings: parsed.data.writeSettings,
    });

    await recordAuditEvent({
      orgId: auth.orgId,
      action: "collections_update",
      status: "success",
      message: "Updated BYOS collection mapping and write configuration.",
      metadata: {
        postDrafts: updated.collectionMapping.postDrafts,
        sentimentScores: updated.collectionMapping.sentimentScores,
        reports: updated.collectionMapping.reports,
      },
    });

    return NextResponse.json({
      ok: true,
      collectionMapping: updated.collectionMapping,
      writeSettings: updated.writeSettings,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
