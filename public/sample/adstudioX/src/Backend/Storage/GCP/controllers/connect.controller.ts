import { NextResponse } from "next/server";
import { testFirestoreConnectionChecks } from "../../core/adapters/firestore.adapter";
import { evictSessionVault } from "../../core/session-vault";
import {
  recordGcpAuditEvent,
  saveEncryptedGcpConnector,
} from "../models/connector.model";
import {
  enforceGcpRateLimit,
  requireAuthenticatedOrg,
} from "../services/auth.service";
import {
  evictGcsClientForOrg,
  testGcsConnectionChecks,
} from "../services/gcs.service";
import { getGcpSetupContextForOrg } from "../services/verification.service";
import type { GcpSecretCredentials } from "../types/gcp.types";
import { GcpConnectorError, toErrorResponse } from "../utils/errors";
import { gcpConnectInputSchema } from "../validators/gcp.validator";

function parseServiceAccountCredentials(rawJson: string): {
  clientEmail: string;
  privateKey: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as {
      client_email?: string;
      private_key?: string;
    };
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error("missing fields");
    }
    return {
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key,
    };
  } catch {
    throw new GcpConnectorError(
      "INVALID_KEY",
      400,
      "Service account JSON key is invalid."
    );
  }
}

export async function connectController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    enforceGcpRateLimit(auth.orgId, "connect");

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = gcpConnectInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid GCP connection payload.";
      throw new GcpConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    const input = parsed.data;
    const storageType = input.storageType ?? "gcs";
    const { verificationToken } = await getGcpSetupContextForOrg(auth.orgId);

    const credentials: GcpSecretCredentials =
      input.authMethod === "grant_access"
        ? {
            authMethod: "grant_access",
            projectId: input.projectId,
            bucketName: input.bucketName,
          }
        : (() => {
            const keyData = parseServiceAccountCredentials(
              input.serviceAccountKeyJson
            );
            return {
              authMethod: "service_account_key",
              projectId: input.projectId,
              bucketName: input.bucketName,
              clientEmail: keyData.clientEmail,
              privateKey: keyData.privateKey,
            };
          })();

    const probe =
      storageType === "firestore"
        ? await (async () => {
            const fsRes = await testFirestoreConnectionChecks({
              authMethod: input.authMethod,
              projectId: input.projectId,
              databaseId: input.firestoreDatabaseId,
              serviceAccountJson:
                input.authMethod === "service_account_key"
                  ? input.serviceAccountKeyJson
                  : undefined,
            });
            return {
              latencyMs: fsRes.latencyMs,
              checks: fsRes.checks ?? [],
            };
          })()
        : await testGcsConnectionChecks({
            location: input.location,
            prefix: input.basePrefix,
            credentials,
            expectedVerificationToken: verificationToken,
          });

    evictGcsClientForOrg(auth.orgId);
    evictSessionVault(auth.orgId);

    const connector = await saveEncryptedGcpConnector({
      orgId: auth.orgId,
      storageType,
      firestoreDatabaseId: input.firestoreDatabaseId,
      location: input.location,
      basePrefix: input.basePrefix,
      authMethod: input.authMethod,
      credentials,
      latencyMs: probe.latencyMs,
      checks: probe.checks,
    });

    await recordGcpAuditEvent({
      orgId: auth.orgId,
      action: "connect",
      status: "success",
      message: `Encrypted GCP GCS connector saved for ${connector.maskedBucket} (${connector.location}, ${connector.authMethod}).`,
      latencyMs: probe.latencyMs,
      metadata: {
        maskedBucket: connector.maskedBucket,
        location: connector.location,
        authMethod: connector.authMethod,
      },
    });

    return NextResponse.json({
      ok: true,
      connector,
      latencyMs: probe.latencyMs,
      checks: probe.checks,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
