import { NextResponse } from "next/server";
import { testDynamoDbTableAccess } from "../../core/adapters/dynamodb.adapter";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { enforceRateLimit } from "../middleware/rateLimit.middleware";
import { recordAwsAuditEvent } from "../services/audit.service";
import { testS3ConnectionPermissions } from "../services/s3.service";
import {
  getAwsPublicMetadata,
  getDecryptedAwsCredentialsInMemory,
  getSetupContextForOrg,
  recordAwsHealthResult,
} from "../services/vault.service";
import type { AwsSecretCredentials } from "../types/aws.types";
import {
  AwsConnectorError,
  mapAwsSdkError,
  toErrorResponse,
} from "../utils/errors";
import { awsTestInputSchema } from "../validators/aws.validator";

export async function testController(request: Request): Promise<NextResponse> {
  let orgIdForAudit: string | null = null;
  let testingSaved = false;

  try {
    const auth = await requireAuthenticatedOrg();
    orgIdForAudit = auth.orgId;
    enforceRateLimit(auth.orgId, "test");

    const rawBody: unknown = await request.json().catch(() => ({}));
    const parsed = awsTestInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid AWS S3 test payload.";
      throw new AwsConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    const data = parsed.data;
    let credentials: AwsSecretCredentials;
    let region: string;
    let prefix: string;
    let storageType: "s3" | "dynamodb" = data.storageType ?? "s3";
    let tableName: string | undefined = data.tableName;

    if ("authMethod" in data) {
      const { externalId } = await getSetupContextForOrg(auth.orgId);
      region = data.region;
      prefix = data.basePrefix ?? "adstudiox/";
      credentials =
        data.authMethod === "iam_role"
          ? {
              authMethod: "iam_role",
              bucketName: data.bucketName,
              tableName: data.tableName,
              roleArn: data.roleArn,
              externalId,
            }
          : {
              authMethod: "access_keys",
              bucketName: data.bucketName,
              tableName: data.tableName,
              accessKeyId: data.accessKeyId,
              secretAccessKey: data.secretAccessKey,
            };
    } else {
      testingSaved = true;
      const [saved, meta] = await Promise.all([
        getDecryptedAwsCredentialsInMemory(auth.orgId),
        getAwsPublicMetadata(auth.orgId),
      ]);
      credentials = saved.credentials;
      region = data.region ?? saved.region;
      prefix = data.basePrefix ?? saved.pathMapping.basePrefix;
      storageType = meta?.storageType ?? "s3";
      tableName = data.tableName ?? meta?.tableName;
    }

    const result =
      storageType === "dynamodb"
        ? await (async () => {
            const resolvedTable =
              tableName?.trim() ||
              credentials.tableName?.trim() ||
              "adstudiox_byos_records";
            const ddb = await testDynamoDbTableAccess({
              authMethod: credentials.authMethod,
              region,
              tableName: resolvedTable,
              roleArn:
                credentials.authMethod === "iam_role"
                  ? credentials.roleArn
                  : undefined,
              externalId:
                credentials.authMethod === "iam_role"
                  ? credentials.externalId
                  : undefined,
              accessKeyId:
                credentials.authMethod === "access_keys"
                  ? credentials.accessKeyId
                  : undefined,
              secretAccessKey:
                credentials.authMethod === "access_keys"
                  ? credentials.secretAccessKey
                  : undefined,
            });
            return {
              ok: ddb.ok,
              region,
              maskedBucket: resolvedTable,
              latencyMs: ddb.latencyMs,
              permissions: {
                assumeRole: credentials.authMethod === "iam_role",
                headBucket: ddb.ok,
                regionMatch: true,
                putObject: ddb.ok,
                deleteObject: ddb.ok,
              },
            };
          })()
        : await testS3ConnectionPermissions({
            orgId: auth.orgId,
            region,
            prefix,
            credentials,
          });

    if (testingSaved) {
      await recordAwsHealthResult(auth.orgId, {
        status: "connected",
        lastLatencyMs: result.latencyMs,
        lastError: null,
        lastPermissions: result.permissions,
      });
    }

    await recordAwsAuditEvent({
      orgId: auth.orgId,
      action: "test",
      status: "success",
      message: `Verified S3 HeadBucket, Region, PutObject & DeleteObject for ${result.maskedBucket} (${region}).`,
      latencyMs: result.latencyMs,
      metadata: {
        maskedBucket: result.maskedBucket,
        region,
      },
    });

    return NextResponse.json({
      ok: true,
      latencyMs: result.latencyMs,
      maskedBucket: result.maskedBucket,
      permissions: result.permissions,
    });
  } catch (err) {
    if (orgIdForAudit) {
      const mapped = mapAwsSdkError(err, "s3");
      if (mapped.code !== "RATE_LIMITED") {
        if (testingSaved) {
          await recordAwsHealthResult(orgIdForAudit, {
            status: "error",
            lastLatencyMs: null,
            lastError: mapped.safeMessage,
          }).catch(() => {});
        }
        await recordAwsAuditEvent({
          orgId: orgIdForAudit,
          action: "test",
          status: "failed",
          message: `S3 connection test failed: ${mapped.safeMessage}`,
          metadata: { errorCode: mapped.code },
        }).catch(() => {});
      }
    }
    return toErrorResponse(err);
  }
}
