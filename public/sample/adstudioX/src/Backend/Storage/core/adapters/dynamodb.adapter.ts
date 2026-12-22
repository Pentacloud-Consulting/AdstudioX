import {
  DescribeTableCommand,
  DynamoDBClient,
} from "@aws-sdk/client-dynamodb";
import {
  BatchWriteCommand,
  DynamoDBDocumentClient,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import { AWS_REQUEST_TIMEOUT_MS } from "../../AWS/config/constants";
import { assumeCustomerIamRole } from "../../AWS/services/sts.service";
import { getAwsPublicMetadata } from "../../AWS/services/vault.service";
import { chunkRecords, sleepMs } from "../../shared/writer.util";
import { getDecryptedSessionCredentials } from "../session-vault";
import type {
  BatchWriteItem,
  HealthResult,
  PayloadKind,
  StorageAdapter,
  StoragePayload,
  TestResult,
  WriteMeta,
  WriteResult,
} from "../storage.types";
import { StorageError } from "../storage.types";

const DYNAMODB_MAX_BATCH_SIZE = 25;
const DEFAULT_DYNAMODB_TABLE = "adstudiox_byos_records";

interface CachedDynamoClient {
  rawClient: DynamoDBClient;
  docClient: DynamoDBDocumentClient;
  tableName: string;
  expiresAt: number;
}

const dynamoClientPool = new Map<string, CachedDynamoClient>();

function buildSortKey(kind: PayloadKind, meta: WriteMeta): string {
  const datePart = (meta.timestamp ?? new Date().toISOString()).slice(0, 10);
  return `${kind}#${datePart}#${meta.id}`;
}

export async function testDynamoDbTableAccess(params: {
  orgId?: string;
  authMethod: "iam_role" | "access_keys";
  region: string;
  tableName: string;
  roleArn?: string;
  externalId?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): Promise<TestResult> {
  const startedAt = Date.now();
  const credentials: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken?: string;
  } =
    params.authMethod === "iam_role"
      ? await (async () => {
          if (!params.roleArn || !params.externalId) {
            throw new StorageError({
              code: "INVALID_CONFIG",
              provider: "dynamodb",
              message: "Role ARN and ExternalId are required for DynamoDB IAM Role auth.",
            });
          }
          const sts = await assumeCustomerIamRole({
            orgId: params.orgId ?? "byos-test",
            roleArn: params.roleArn,
            externalId: params.externalId,
            region: params.region,
          });
          return {
            accessKeyId: sts.accessKeyId,
            secretAccessKey: sts.secretAccessKey,
            sessionToken: sts.sessionToken,
          };
        })()
      : (() => {
          if (!params.accessKeyId || !params.secretAccessKey) {
            throw new StorageError({
              code: "INVALID_CONFIG",
              provider: "dynamodb",
              message: "Access Key ID and Secret Access Key are required for DynamoDB.",
            });
          }
          return {
            accessKeyId: params.accessKeyId,
            secretAccessKey: params.secretAccessKey,
          };
        })();

  const client = new DynamoDBClient({
    region: params.region,
    credentials,
    requestHandler: {
      requestTimeout: AWS_REQUEST_TIMEOUT_MS,
    } as Record<string, unknown>,
  });

  try {
    const res = await client.send(
      new DescribeTableCommand({ TableName: params.tableName })
    );
    const status = res.Table?.TableStatus ?? "UNKNOWN";
    const latencyMs = Date.now() - startedAt;
    return {
      ok: status === "ACTIVE" || status === "UPDATING",
      provider: "dynamodb",
      latencyMs,
      message: `DynamoDB table "${params.tableName}" status: ${status}.`,
      checks: [
        {
          name: "Credentials / STS AssumeRole",
          passed: true,
          message:
            params.authMethod === "iam_role"
              ? "Short-lived STS credentials issued."
              : "IAM access key credentials accepted.",
        },
        {
          name: "DescribeTable",
          passed: status === "ACTIVE" || status === "UPDATING",
          message: `Table "${params.tableName}" is ${status}.`,
        },
      ],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "DynamoDB DescribeTable failed.";
    throw new StorageError({
      code:
        msg.includes("AccessDenied") || msg.includes("UnrecognizedClient")
          ? "AUTH_FAILED"
          : "WRITE_FAILED",
      provider: "dynamodb",
      message: msg,
    });
  } finally {
    client.destroy();
  }
}

export class DynamoDbStorageAdapter implements StorageAdapter {
  public readonly provider = "dynamodb" as const;

  constructor(private readonly workspaceId: string) {}

  private async getDocClient(): Promise<{
    docClient: DynamoDBDocumentClient;
    tableName: string;
  }> {
    const now = Date.now();
    const existing = dynamoClientPool.get(this.workspaceId);
    if (existing && existing.expiresAt > now) {
      return {
        docClient: existing.docClient,
        tableName: existing.tableName,
      };
    }

    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "dynamodb"
    );
    if (cred.provider !== "dynamodb" && cred.provider !== "s3") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "dynamodb",
        message: "Invalid AWS DynamoDB credential payload.",
      });
    }

    const awsCreds: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken?: string;
      expiresAt: number;
    } =
      cred.authMethod === "iam_role"
        ? await (async () => {
            if (!cred.roleArn || !cred.externalId) {
              throw new StorageError({
                code: "INVALID_CONFIG",
                provider: "dynamodb",
                message: "Missing IAM Role ARN or ExternalId.",
              });
            }
            const sts = await assumeCustomerIamRole({
              orgId: this.workspaceId,
              roleArn: cred.roleArn,
              externalId: cred.externalId,
              region: cred.region,
            });
            return {
              accessKeyId: sts.accessKeyId,
              secretAccessKey: sts.secretAccessKey,
              sessionToken: sts.sessionToken,
              expiresAt: sts.expirationMs - 60_000,
            };
          })()
        : (() => {
            if (!cred.accessKeyId || !cred.secretAccessKey) {
              throw new StorageError({
                code: "INVALID_CONFIG",
                provider: "dynamodb",
                message: "Missing AWS Access Key credentials.",
              });
            }
            return {
              accessKeyId: cred.accessKeyId,
              secretAccessKey: cred.secretAccessKey,
              expiresAt: now + 5 * 60_000,
            };
          })();

    const rawClient = new DynamoDBClient({
      region: cred.region,
      credentials: {
        accessKeyId: awsCreds.accessKeyId,
        secretAccessKey: awsCreds.secretAccessKey,
        sessionToken: awsCreds.sessionToken,
      },
    });
    const docClient = DynamoDBDocumentClient.from(rawClient, {
      marshallOptions: { removeUndefinedValues: true },
    });
    const tableName = cred.tableName?.trim() || DEFAULT_DYNAMODB_TABLE;

    if (existing) {
      existing.rawClient.destroy();
    }
    dynamoClientPool.set(this.workspaceId, {
      rawClient,
      docClient,
      tableName,
      expiresAt: awsCreds.expiresAt,
    });

    return { docClient, tableName };
  }

  public async testConnection(): Promise<TestResult> {
    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "dynamodb"
    );
    if (cred.provider !== "dynamodb" && cred.provider !== "s3") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "dynamodb",
        message: "Invalid AWS DynamoDB credential payload.",
      });
    }
    return testDynamoDbTableAccess({
      authMethod: cred.authMethod,
      region: cred.region,
      tableName: cred.tableName?.trim() || DEFAULT_DYNAMODB_TABLE,
      roleArn: cred.roleArn,
      externalId: cred.externalId,
      accessKeyId: cred.accessKeyId,
      secretAccessKey: cred.secretAccessKey,
    });
  }

  public async write(
    kind: PayloadKind,
    payload: StoragePayload,
    meta: WriteMeta
  ): Promise<WriteResult> {
    const startedAt = Date.now();
    const metaInfo = await getAwsPublicMetadata(this.workspaceId);
    const pipeline = metaInfo?.writePipeline;
    if (
      (kind === "draft" && pipeline && !pipeline.writeDrafts) ||
      (kind === "sentiment" && pipeline && !pipeline.writeSentiment) ||
      (kind === "report" && pipeline && !pipeline.writeReports)
    ) {
      return {
        ok: true,
        provider: "dynamodb",
        kind,
        id: meta.id,
        skipped: true,
        reason: `${kind} streaming is disabled in write pipeline settings.`,
        attempts: 0,
        latencyMs: 0,
      };
    }

    const { docClient, tableName } = await this.getDocClient();
    const item = {
      workspaceId: meta.workspaceId,
      sk: buildSortKey(kind, meta),
      id: meta.id,
      kind,
      writtenAt: meta.timestamp ?? new Date().toISOString(),
      payload,
    };

    try {
      await docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: item,
        })
      );
      return {
        ok: true,
        provider: "dynamodb",
        kind,
        id: meta.id,
        destination: tableName,
        attempts: 1,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "DynamoDB PutItem failed.";
      throw new StorageError({
        code: msg.includes("ProvisionedThroughputExceeded")
          ? "RATE_LIMITED"
          : "WRITE_FAILED",
        provider: "dynamodb",
        message: msg,
        retryable: true,
      });
    }
  }

  public async writeBatch(
    kind: PayloadKind,
    items: BatchWriteItem[]
  ): Promise<WriteResult[]> {
    if (items.length === 0) return [];
    const startedAt = Date.now();
    const { docClient, tableName } = await this.getDocClient();
    const chunks = chunkRecords(items, DYNAMODB_MAX_BATCH_SIZE);
    let totalAttempts = 0;

    for (const chunk of chunks) {
      let pendingRequests = chunk.map((entry) => ({
        PutRequest: {
          Item: {
            workspaceId: entry.meta.workspaceId,
            sk: buildSortKey(kind, entry.meta),
            id: entry.meta.id,
            kind,
            writtenAt: entry.meta.timestamp ?? new Date().toISOString(),
            payload: entry.payload,
          },
        },
      }));

      let attempt = 0;
      const maxAttempts = 4;

      while (pendingRequests.length > 0) {
        attempt += 1;
        totalAttempts += 1;
        try {
          const response = await docClient.send(
            new BatchWriteCommand({
              RequestItems: {
                [tableName]: pendingRequests,
              },
            })
          );
          const unprocessed = response.UnprocessedItems?.[tableName] ?? [];
          if (unprocessed.length === 0) {
            pendingRequests = [];
          } else {
            if (attempt >= maxAttempts) {
              throw new StorageError({
                code: "RATE_LIMITED",
                provider: "dynamodb",
                message: `DynamoDB BatchWriteItem left ${unprocessed.length} unprocessed items after retries.`,
              });
            }
            pendingRequests = unprocessed as typeof pendingRequests;
            await sleepMs(150 * Math.pow(2, attempt - 1));
          }
        } catch (err) {
          if (err instanceof StorageError) throw err;
          if (attempt >= maxAttempts) {
            throw new StorageError({
              code: "WRITE_FAILED",
              provider: "dynamodb",
              message:
                err instanceof Error
                  ? err.message
                  : "DynamoDB BatchWriteItem failed.",
            });
          }
          await sleepMs(150 * Math.pow(2, attempt - 1));
        }
      }
    }

    const totalLatency = Date.now() - startedAt;
    return items.map((entry) => ({
      ok: true,
      provider: "dynamodb",
      kind,
      id: entry.meta.id,
      destination: tableName,
      attempts: Math.max(1, totalAttempts),
      latencyMs: totalLatency,
    }));
  }

  public async health(): Promise<HealthResult> {
    try {
      const res = await this.testConnection();
      return {
        ok: res.ok,
        provider: "dynamodb",
        status: res.ok ? "healthy" : "error",
        latencyMs: res.latencyMs,
        checkedAt: new Date().toISOString(),
        message: res.message,
      };
    } catch (err) {
      return {
        ok: false,
        provider: "dynamodb",
        status: "error",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message:
          err instanceof Error ? err.message : "DynamoDB health check failed.",
      };
    }
  }

  public async close(): Promise<void> {
    const existing = dynamoClientPool.get(this.workspaceId);
    if (existing) {
      existing.rawClient.destroy();
      dynamoClientPool.delete(this.workspaceId);
    }
  }
}
