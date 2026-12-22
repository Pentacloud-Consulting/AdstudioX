import { NextResponse } from "next/server";
import { testDynamoDbTableAccess } from "../../core/adapters/dynamodb.adapter";
import { evictSessionVault } from "../../core/session-vault";
import { requireAuthenticatedOrg } from "../middleware/auth.middleware";
import { enforceRateLimit } from "../middleware/rateLimit.middleware";
import { recordAwsAuditEvent } from "../services/audit.service";
import {
  evictS3ClientForOrg,
  testS3ConnectionPermissions,
} from "../services/s3.service";
import {
  getSetupContextForOrg,
  saveEncryptedAwsConnector,
} from "../services/vault.service";
import type { AwsSecretCredentials } from "../types/aws.types";
import { AwsConnectorError, toErrorResponse } from "../utils/errors";
import { awsConnectInputSchema } from "../validators/aws.validator";

export async function connectController(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    enforceRateLimit(auth.orgId, "connect");

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = awsConnectInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid AWS S3 connection payload.";
      throw new AwsConnectorError("INVALID_INPUT", 400, firstIssue);
    }

    const input = parsed.data;
    const storageType = input.storageType ?? "s3";
    const { externalId } = await getSetupContextForOrg(auth.orgId);

    const credentials: AwsSecretCredentials =
      input.authMethod === "iam_role"
        ? {
            authMethod: "iam_role",
            bucketName: input.bucketName,
            tableName: input.tableName,
            roleArn: input.roleArn,
            externalId,
          }
        : {
            authMethod: "access_keys",
            bucketName: input.bucketName,
            tableName: input.tableName,
            accessKeyId: input.accessKeyId,
            secretAccessKey: input.secretAccessKey,
          };

    const probe =
      storageType === "dynamodb"
        ? await (async () => {
            const ddb = await testDynamoDbTableAccess({
              authMethod: input.authMethod,
              region: input.region,
              tableName: input.tableName?.trim() || "adstudiox_byos_records",
              roleArn: input.authMethod === "iam_role" ? input.roleArn : undefined,
              externalId,
              accessKeyId:
                input.authMethod === "access_keys" ? input.accessKeyId : undefined,
              secretAccessKey:
                input.authMethod === "access_keys"
                  ? input.secretAccessKey
                  : undefined,
            });
            return {
              latencyMs: ddb.latencyMs,
              permissions: {
                assumeRole: input.authMethod === "iam_role",
                headBucket: ddb.ok,
                regionMatch: true,
                putObject: ddb.ok,
                deleteObject: ddb.ok,
              },
            };
          })()
        : await testS3ConnectionPermissions({
            orgId: auth.orgId,
            region: input.region,
            prefix: input.basePrefix,
            credentials,
          });

    evictS3ClientForOrg(auth.orgId);
    evictSessionVault(auth.orgId);

    const connector = await saveEncryptedAwsConnector({
      orgId: auth.orgId,
      storageType,
      tableName: input.tableName,
      bucketName: input.bucketName,
      region: input.region,
      basePrefix: input.basePrefix,
      authMethod: input.authMethod,
      credentials,
      latencyMs: probe.latencyMs,
      permissions: probe.permissions,
    });

    await recordAwsAuditEvent({
      orgId: auth.orgId,
      action: "connect",
      status: "success",
      message: `Encrypted AWS S3 connector saved for ${connector.maskedBucket} (${connector.region}, ${connector.authMethod}).`,
      latencyMs: probe.latencyMs,
      metadata: {
        maskedBucket: connector.maskedBucket,
        region: connector.region,
        authMethod: connector.authMethod,
      },
    });

    return NextResponse.json({
      ok: true,
      connector,
      latencyMs: probe.latencyMs,
      permissions: probe.permissions,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
