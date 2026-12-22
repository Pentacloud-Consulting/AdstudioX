import type { SharedEncryptedPayload } from "../../shared/types";

export type AwsErrorCode =
  | "INVALID_INPUT"
  | "ACCESS_DENIED"
  | "BUCKET_NOT_FOUND"
  | "REGION_MISMATCH"
  | "ROLE_ASSUME_FAILED"
  | "TIMEOUT"
  | "RATE_LIMITED";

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

export type AwsSecretCredentials =
  | {
      authMethod: "iam_role";
      bucketName: string;
      tableName?: string;
      roleArn: string;
      externalId: string;
    }
  | {
      authMethod: "access_keys";
      bucketName: string;
      tableName?: string;
      accessKeyId: string;
      secretAccessKey: string;
    };

export interface AwsConnectorRecord {
  orgId: string;
  storageType?: AwsStorageType;
  tableName?: string;
  maskedBucket: string;
  maskedKeyHint: string | null;
  region: string;
  authMethod: AwsAuthMethod;
  externalId: string;
  encryptedCredentials: SharedEncryptedPayload;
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

export interface AwsPaginatedLogsResult {
  logs: AwsAuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AuthenticatedOrgContext {
  orgId: string;
  email: string;
  name: string;
}

export interface S3PostDraftPayload {
  draftId: string;
  platform: string;
  title?: string;
  caption: string;
  mediaUrls?: string[];
  scheduledFor?: string;
  createdAt: string;
}

export interface S3SentimentScorePayload {
  commentId: string;
  postId: string;
  platform: string;
  sentiment:
    | "positive"
    | "neutral"
    | "negative"
    | "purchase_intent"
    | "support_escalation";
  confidence: number;
  analyzedAt: string;
}

export interface S3ReportPayload {
  reportId: string;
  periodStart: string;
  periodEnd: string;
  channels: string[];
  metrics: Record<string, number>;
  generatedAt: string;
}

export interface S3WriteResult {
  ok: boolean;
  skipped?: boolean;
  bucket: string;
  key: string;
  recordCount: number;
  attempts: number;
  latencyMs: number;
  sseMode: SseMode;
  reason?: string;
}
