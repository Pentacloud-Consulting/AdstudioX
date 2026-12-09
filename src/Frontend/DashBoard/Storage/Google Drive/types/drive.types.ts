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

export type DriveAuditStatus = "success" | "failed";

export interface DriveAuditLogEntry {
  id: string;
  orgId: string;
  action: DriveAuditAction;
  status: DriveAuditStatus;
  message: string;
  latencyMs: number | null;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface DriveAuthUrlResponse {
  ok: true;
  url: string;
}

export interface DriveStatusResponse {
  ok: true;
  connected: boolean;
  connector: DriveConnectorPublicMetadata | null;
}

export interface DriveTestResponse {
  ok: true;
  latencyMs: number;
  checks: DriveCheckItem[];
}

export interface DriveDisconnectResponse {
  ok: true;
  disconnected: boolean;
  revokedAtGoogle: boolean;
}

export interface DriveFoldersListResponse {
  ok: true;
  folders: DriveFolderSummary[];
}

export interface DriveFolderUpdateResponse {
  ok: true;
  connector: DriveConnectorPublicMetadata;
}

export interface DrivePathsResponse {
  ok: true;
  pathMapping: DrivePathMapping;
  writePipeline: DriveWritePipeline;
  configured?: boolean;
}

export interface DrivePaginatedLogsResponse {
  ok: true;
  logs: DriveAuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DriveFolderErrors {
  folderName?: string;
  folderId?: string;
}

export interface DrivePathMappingErrors {
  draftsFolder?: string;
  sentimentFolder?: string;
  reportsFolder?: string;
}

export interface DriveWritePipelineErrors {
  batchSize?: string;
  retryCount?: string;
}

export interface ToastNotification {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message: string;
}
