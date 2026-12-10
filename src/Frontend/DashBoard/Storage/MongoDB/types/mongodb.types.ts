export type ConnectorStatus = "connected" | "disconnected" | "error";

export interface CollectionMapping {
  postDrafts: string;
  sentimentScores: string;
  reports: string;
}

export interface WriteSettings {
  writeDrafts: boolean;
  writeSentiment: boolean;
  writeReports: boolean;
  batchSize: number;
  retryCount: number;
}

export interface ConnectorPublicMetadata {
  orgId: string;
  maskedHost: string;
  dbName: string;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  collectionMapping: CollectionMapping;
  writeSettings: WriteSettings;
  createdAt: string;
  updatedAt: string;
}

export type AuditAction =
  | "connect"
  | "test"
  | "disconnect"
  | "write"
  | "collections_update"
  | "health_check";

export type AuditStatus = "success" | "failed";

export interface AuditLogEntry {
  id: string;
  orgId: string;
  action: AuditAction;
  status: AuditStatus;
  message: string;
  latencyMs: number | null;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface PaginatedLogsResponse {
  ok: true;
  logs: AuditLogEntry[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StatusResponse {
  ok: true;
  connected: boolean;
  connector: ConnectorPublicMetadata | null;
  savedUri?: string | null;
}

export interface TestResponse {
  ok: true;
  latencyMs: number;
  maskedHost: string;
}

export interface ConnectResponse {
  ok: true;
  connector: ConnectorPublicMetadata;
  latencyMs: number;
  savedUri?: string | null;
}

export interface CollectionsResponse {
  ok: true;
  collectionMapping: CollectionMapping;
  writeSettings: WriteSettings;
  configured?: boolean;
}

export interface DisconnectResponse {
  ok: true;
  disconnected: boolean;
}

export interface ConnectionFormErrors {
  uri?: string;
  dbName?: string;
}

export interface CollectionMappingErrors {
  postDrafts?: string;
  sentimentScores?: string;
  reports?: string;
}

export interface WriteSettingsErrors {
  batchSize?: string;
  retryCount?: string;
}

export interface ToastNotification {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message: string;
}
