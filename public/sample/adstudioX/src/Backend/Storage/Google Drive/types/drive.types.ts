import type {
  SharedAuditLogRecord,
  SharedEncryptedPayload,
  SharedPaginatedLogs,
} from "../../shared/types";

export type DriveErrorCode =
  | "OAUTH_STATE_INVALID"
  | "OAUTH_DENIED"
  | "NO_REFRESH_TOKEN"
  | "SCOPE_MISSING"
  | "REAUTH_REQUIRED"
  | "FOLDER_NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "TIMEOUT";

export type DriveConnectorStatus =
  | "connected"
  | "disconnected"
  | "reauth_required"
  | "error";

export type DriveFileFormat = "json" | "jsonl";

export type DriveFolderMode = "auto_create" | "existing";

export interface DriveCheckItem {
  name: string;
  passed: boolean;
  message: string;
}

export interface DrivePathMapping {
  draftsFolder: string;
  sentimentFolder: string;
  reportsFolder: string;
  datePartitioning: boolean;
}

export interface DriveWritePipeline {
  writeDrafts: boolean;
  writeSentiment: boolean;
  writeReports: boolean;
  fileFormat: DriveFileFormat;
  batchSize: number;
  retryCount: number;
}

export interface DriveOAuthStateRecord {
  state: string;
  nonce: string;
  orgId: string;
  codeVerifier: string;
  expiresAt: string;
  createdAt: string;
}

export interface DriveConnectorRecord {
  orgId: string;
  googleAccountId: string;
  maskedEmail: string;
  displayName: string;
  avatarUrl: string | null;
  grantedScopes: string[];
  encryptedRefreshToken: SharedEncryptedPayload;
  rootFolderMode: DriveFolderMode;
  rootFolderId: string | null;
  rootFolderName: string;
  status: DriveConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastChecks: DriveCheckItem[] | null;
  pathMapping: DrivePathMapping;
  writePipeline: DriveWritePipeline;
  createdAt: string;
  updatedAt: string;
}

export interface DriveConnectorPublicMetadata {
  orgId: string;
  googleAccountId: string;
  maskedEmail: string;
  displayName: string;
  avatarUrl: string | null;
  grantedScopes: string[];
  rootFolderMode: DriveFolderMode;
  rootFolderId: string | null;
  rootFolderName: string;
  status: DriveConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastChecks: DriveCheckItem[] | null;
  pathMapping: DrivePathMapping;
  writePipeline: DriveWritePipeline;
  createdAt: string;
  updatedAt: string;
}

export interface DriveFolderSummary {
  id: string;
  name: string;
  modifiedTime: string | null;
}

export type DriveAuditAction =
  | "connect"
  | "test"
  | "disconnect"
  | "write"
  | "folder_update"
  | "paths_update"
  | "health_check"
  | "reauth_required";

export type DriveAuditLogEntry = SharedAuditLogRecord<DriveAuditAction>;
export type DrivePaginatedLogsResult = SharedPaginatedLogs<DriveAuditAction>;

export interface DrivePostDraftPayload {
  draftId: string;
  platform: string;
  title?: string;
  caption: string;
  mediaUrls?: string[];
  scheduledFor?: string;
  createdAt: string;
}

export interface DriveSentimentScorePayload {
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

export interface DriveReportPayload {
  reportId: string;
  periodStart: string;
  periodEnd: string;
  channels: string[];
  metrics: Record<string, number>;
  generatedAt: string;
}

export interface DriveWriteResult {
  ok: boolean;
  skipped?: boolean;
  fileId: string;
  fileName: string;
  folderPath: string;
  recordCount: number;
  attempts: number;
  latencyMs: number;
  reason?: string;
}
