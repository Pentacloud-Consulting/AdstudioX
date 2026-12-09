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

export interface GcpSetupContext {
  platformServiceAccountEmail: string;
  verificationToken: string;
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

export type GcpAuditStatus = "success" | "failed";

export interface GcpAuditLogEntry {
  id: string;
  orgId: string;
  action: GcpAuditAction;
  status: GcpAuditStatus;
  message: string;
  latencyMs: number | null;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface GcpStatusResponse {
  ok: true;
  connected: boolean;
  connector: GcpConnectorPublicMetadata | null;
  setupContext: GcpSetupContext;
}

export interface GcpTestResponse {
  ok: true;
  latencyMs: number;
  maskedBucket: string;
  checks: GcpVerificationCheck[];
}

export interface GcpConnectResponse {
  ok: true;
  connector: GcpConnectorPublicMetadata;
  latencyMs: number;
  checks: GcpVerificationCheck[];
}

export interface GcpPathsResponse {
  ok: true;
  pathMapping: GcpPathMapping;
  writePipeline: GcpWritePipeline;
  configured?: boolean;
}

export interface GcpDisconnectResponse {
  ok: true;
  disconnected: boolean;
}

export interface GcpPaginatedLogsResponse {
  ok: true;
  logs: GcpAuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GcpConnectionFormErrors {
  projectId?: string;
  bucketName?: string;
  firestoreDatabaseId?: string;
  location?: string;
  basePrefix?: string;
  serviceAccountKeyJson?: string;
}

export interface GcpPathMappingErrors {
  basePrefix?: string;
  draftsPrefix?: string;
  sentimentPrefix?: string;
  reportsPrefix?: string;
}

export interface GcpWritePipelineErrors {
  batchSize?: string;
  retryCount?: string;
  kmsKeyName?: string;
}

export interface ToastNotification {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message: string;
}
