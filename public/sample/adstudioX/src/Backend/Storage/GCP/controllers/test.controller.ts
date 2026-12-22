import { NextResponse } from "next/server";
import { testFirestoreConnectionChecks } from "../../core/adapters/firestore.adapter";
import {
  getDecryptedGcpCredentialsInMemory,
  getGcpPublicMetadata,
  recordGcpAuditEvent,
  recordGcpHealthResult,
} from "../models/connector.model";
import {
  enforceGcpRateLimit,
  requireAuthenticatedOrg,
} from "../services/auth.service";
import { testGcsConnectionChecks } from "../services/gcs.service";
import { getGcpSetupContextForOrg } from "../services/verification.service";
import type { GcpSecretCredentials } from "../types/gcp.types";
import {
  GcpConnectorError,
  mapGcsSdkError,
  toErrorResponse,
} from "../utils/errors";
import { gcpTestInputSchema } from "../validators/gcp.validator";

export async function testController(request: Request): Promise<NextResponse> {
  let orgIdForAudit: string | null = null;
  let testingSaved = false;

  try {
    const auth = await requireAuthenticatedOrg();
    orgIdForAudit = auth.orgId;
    enforceGcpRateLimit(auth.orgId, "test");

    const rawBody: unknown = await request.json().catch(() => ({}));
    const parsed = gcpTestInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid GCP test payload.";
      throw new GcpConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    const data = parsed.data;
    const { verificationToken } = await getGcpSetupContextForOrg(auth.orgId);

    let credentials: GcpSecretCredentials;
    let location: string;
    let prefix: string;
    let storageType: "gcs" | "firestore" = data.storageType ?? "gcs";
    let firestoreDatabaseId: string | undefined = data.firestoreDatabaseId;

    if ("authMethod" in data) {
      location = data.location;
      prefix = data.basePrefix ?? "adstudiox/";
      if (data.authMethod === "grant_access") {
        credentials = {
          authMethod: "grant_access",
          projectId: data.projectId,
          bucketName: data.bucketName,
        };
      } else {
        const parsedKey = JSON.parse(data.serviceAccountKeyJson) as {
          client_email: string;
          private_key: string;
        };
        credentials = {
          authMethod: "service_account_key",
          projectId: data.projectId,
          bucketName: data.bucketName,
          clientEmail: parsedKey.client_email,
          privateKey: parsedKey.private_key,
        };
      }
    } else {
      testingSaved = true;
      const [saved, meta] = await Promise.all([
        getDecryptedGcpCredentialsInMemory(auth.orgId),
        getGcpPublicMetadata(auth.orgId),
      ]);
      credentials = saved.credentials;
      location = data.location ?? saved.location;
      prefix = data.basePrefix ?? saved.pathMapping.basePrefix;
      storageType = meta?.storageType ?? "gcs";
      firestoreDatabaseId =
        data.firestoreDatabaseId ?? meta?.firestoreDatabaseId;
    }

    const result =
      storageType === "firestore"
        ? await (async () => {
            const fsRes = await testFirestoreConnectionChecks({
              authMethod: credentials.authMethod,
              projectId: credentials.projectId,
              databaseId: firestoreDatabaseId,
              serviceAccountJson:
                credentials.authMethod === "service_account_key"
                  ? JSON.stringify({
                      client_email: credentials.clientEmail,
                      private_key: credentials.privateKey,
                    })
                  : undefined,
            });
            return {
              ok: fsRes.ok,
              location,
              maskedBucket: firestoreDatabaseId?.trim() || "(default)",
              latencyMs: fsRes.latencyMs,
              checks: fsRes.checks ?? [],
            };
          })()
        : await testGcsConnectionChecks({
            location,
            prefix,
            credentials,
            expectedVerificationToken: verificationToken,
          });

    if (testingSaved) {
      await recordGcpHealthResult(auth.orgId, {
        status: "connected",
        lastLatencyMs: result.latencyMs,
        lastError: null,
        lastChecks: result.checks,
      });
    }

    await recordGcpAuditEvent({
      orgId: auth.orgId,
      action: "test",
      status: "success",
      message: `Verified GCS metadata, ownership label, write & cleanup for ${result.maskedBucket} (${location}).`,
      latencyMs: result.latencyMs,
      metadata: {
        maskedBucket: result.maskedBucket,
        location,
      },
    });

    return NextResponse.json({
      ok: true,
      latencyMs: result.latencyMs,
      maskedBucket: result.maskedBucket,
      checks: result.checks,
    });
  } catch (err) {
    if (orgIdForAudit) {
      const mapped = mapGcsSdkError(err);
      if (mapped.code !== "RATE_LIMITED") {
        if (testingSaved) {
          await recordGcpHealthResult(orgIdForAudit, {
            status: "error",
            lastLatencyMs: null,
            lastError: mapped.safeMessage,
          }).catch(() => {});
        }
        await recordGcpAuditEvent({
          orgId: orgIdForAudit,
          action: "test",
          status: "failed",
          message: `GCS connection test failed: ${mapped.safeMessage}`,
          metadata: { errorCode: mapped.code },
        }).catch(() => {});
      }
    }
    return toErrorResponse(err);
  }
}
