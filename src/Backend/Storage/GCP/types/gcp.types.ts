import type {
  SharedAuditLogRecord,
  SharedEncryptedPayload,
  SharedPaginatedLogs,
} from "../../shared/types";

export type GcpErrorCode =
  | "INVALID_INPUT"
  | "PERMISSION_DENIED"
  | "BUCKET_NOT_FOUND"
  | "VERIFICATION_FAILED"
  | "INVALID_KEY"
  | "LOCATION_MISMATCH"
  | "TIMEOUT"
  | "RATE_LIMITED";

export type GcpAuthMethod = "grant_access" | "service_account_key";

export type GcpStorageType = "gcs" | "firestore";

export type ConnectorStatus = "connected" | "disconnected" | "error";

export type GcsFileFormat = "json" | "jsonl";

export type GcsEncryptionMode = "google_managed" | "cmek";

export interface GcpVerificationCheck {
  name: string;
  passed: boolean;
  message: string;
}

export interface GcpPathMapping {
  basePrefix: string;
  draftsPrefix: string;
  sentimentPrefix: string;
  reportsPrefix: string;
}

export interface GcpWritePipeline {
  writeDrafts: boolean;
  writeSentiment: boolean;
  writeReports: boolean;
  fileFormat: GcsFileFormat;
  batchSize: number;
  retryCount: number;
  encryptionMode: GcsEncryptionMode;
  kmsKeyName: string;
}

export type GcpSecretCredentials =
  | {
      authMethod: "grant_access";
      projectId: string;
      bucketName: string;
    }
  | {
      authMethod: "service_account_key";
      projectId: string;
      bucketName: string;
      clientEmail: string;
      privateKey: string;
    };

export interface GcpConnectorRecord {
  orgId: string;
  storageType?: GcpStorageType;
  firestoreDatabaseId?: string;
  maskedBucket: string;
  maskedProject: string;
  maskedKeyHint: string | null;
  location: string;
  authMethod: GcpAuthMethod;
  verificationToken: string;
  encryptedCredentials: SharedEncryptedPayload;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastChecks: GcpVerificationCheck[] | null;
  pathMapping: GcpPathMapping;
  writePipeline: GcpWritePipeline;
  createdAt: string;
  updatedAt: string;
}

export interface GcpConnectorPublicMetadata {
  orgId: string;
  storageType?: GcpStorageType;
  firestoreDatabaseId?: string;
  maskedBucket: string;
  maskedProject: string;
  maskedKeyHint: string | null;
  location: string;
  authMethod: GcpAuthMethod;
  verificationToken: string;
  platformServiceAccountEmail: string;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastChecks: GcpVerificationCheck[] | null;
  pathMapping: GcpPathMapping;
  writePipeline: GcpWritePipeline;
  createdAt: string;
  updatedAt: string;
}

export type GcpAuditAction =
  | "connect"
  | "test"
  | "disconnect"
  | "write"
  | "paths_update"
  | "health_check";

export type GcpAuditLogEntry = SharedAuditLogRecord<GcpAuditAction>;
export type GcpPaginatedLogsResult = SharedPaginatedLogs<GcpAuditAction>;

export interface GcsPostDraftPayload {
  draftId: string;
  platform: string;
  title?: string;
  caption: string;
  mediaUrls?: string[];
  scheduledFor?: string;
  createdAt: string;
}

export interface GcsSentimentScorePayload {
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

export interface GcsReportPayload {
  reportId: string;
  periodStart: string;
  periodEnd: string;
  channels: string[];
  metrics: Record<string, number>;
  generatedAt: string;
}

export interface GcsWriteResult {
  ok: boolean;
  skipped?: boolean;
  bucket: string;
  objectKey: string;
  recordCount: number;
  attempts: number;
  latencyMs: number;
  encryptionMode: GcsEncryptionMode;
  reason?: string;
}
