export type AwsAuthMethod = "iam_role" | "access_keys";

export type AwsStorageType = "s3" | "dynamodb";

export type ConnectorStatus = "connected" | "disconnected" | "error";

export type S3FileFormat = "json" | "jsonl";

export type SseMode = "AES256" | "aws:kms";

export interface AwsPathMapping {
  basePrefix: string;
  draftsPrefix: string;
  sentimentPrefix: string;
  reportsPrefix: string;
}

export interface AwsWritePipeline {
  writeDrafts: boolean;
  writeSentiment: boolean;
  writeReports: boolean;
  fileFormat: S3FileFormat;
  batchSize: number;
  retryCount: number;
  sseMode: SseMode;
  kmsKeyArn: string;
}

export interface PermissionCheckResult {
  assumeRole?: boolean;
  headBucket: boolean;
  regionMatch: boolean;
  putObject: boolean;
  deleteObject: boolean;
}

export interface AwsSetupContext {
  platformAccountId: string;
  externalId: string;
}

export interface AwsConnectorPublicMetadata {
  orgId: string;
  storageType?: AwsStorageType;
  tableName?: string;
  maskedBucket: string;
  maskedKeyHint: string | null;
  region: string;
  authMethod: AwsAuthMethod;
  externalId: string;
  platformAccountId: string;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastPermissions: PermissionCheckResult | null;
  pathMapping: AwsPathMapping;
  writePipeline: AwsWritePipeline;
  createdAt: string;
  updatedAt: string;
}

export type AwsAuditAction =
  | "connect"
  | "test"
  | "disconnect"
  | "write"
  | "paths_update"
  | "health_check";

export type AwsAuditStatus = "success" | "failed";

export interface AwsAuditLogEntry {
  id: string;
  orgId: string;
  action: AwsAuditAction;
  status: AwsAuditStatus;
  message: string;
  latencyMs: number | null;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface AwsStatusResponse {
  ok: true;
  connected: boolean;
  connector: AwsConnectorPublicMetadata | null;
  setupContext: AwsSetupContext;
}

export interface AwsTestResponse {
  ok: true;
  latencyMs: number;
  maskedBucket: string;
  permissions: PermissionCheckResult;
}

export interface AwsConnectResponse {
  ok: true;
  connector: AwsConnectorPublicMetadata;
  latencyMs: number;
  permissions: PermissionCheckResult;
}

export interface AwsPathsResponse {
  ok: true;
  pathMapping: AwsPathMapping;
  writePipeline: AwsWritePipeline;
  configured?: boolean;
}

export interface AwsDisconnectResponse {
  ok: true;
  disconnected: boolean;
}

export interface AwsPaginatedLogsResponse {
  ok: true;
  logs: AwsAuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AwsConnectionFormErrors {
  bucketName?: string;
  region?: string;
  basePrefix?: string;
  tableName?: string;
  roleArn?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

export interface AwsPathMappingErrors {
  basePrefix?: string;
  draftsPrefix?: string;
  sentimentPrefix?: string;
  reportsPrefix?: string;
}

export interface AwsWritePipelineErrors {
  batchSize?: string;
  retryCount?: string;
  kmsKeyArn?: string;
}

export interface ToastNotification {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message: string;
}
