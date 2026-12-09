export type MongoErrorCode =
  | "INVALID_URI"
  | "AUTH_FAILED"
  | "TIMEOUT"
  | "NETWORK_BLOCKED"
  | "NOT_FOUND"
  | "RATE_LIMITED";

export type ConnectorStatus = "connected" | "disconnected" | "error";

export interface EncryptedPayload {
  iv: string;
  authTag: string;
  ciphertext: string;
  keyVersion: number;
}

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

export interface ConnectorRecord {
  orgId: string;
  maskedHost: string;
  dbName: string;
  encryptedUri: EncryptedPayload;
  status: ConnectorStatus;
  lastTestedAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  collectionMapping: CollectionMapping;
  writeSettings: WriteSettings;
  createdAt: string;
  updatedAt: string;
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

export interface PaginatedLogsResult {
  logs: AuditLogEntry[];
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

export interface PostDraftPayload {
  draftId: string;
  platform: string;
  title?: string;
  caption: string;
  mediaUrls?: string[];
  scheduledFor?: string;
  createdAt: string;
}

export interface SentimentScorePayload {
  commentId: string;
  postId: string;
  platform: string;
  sentiment: "positive" | "neutral" | "negative" | "purchase_intent" | "support_escalation";
  confidence: number;
  analyzedAt: string;
}

export interface ReportPayload {
  reportId: string;
  periodStart: string;
  periodEnd: string;
  channels: string[];
  metrics: Record<string, number>;
  generatedAt: string;
}

export interface WriteBatchResult {
  ok: boolean;
  skipped?: boolean;
  collection: string;
  insertedCount: number;
  attempts: number;
  latencyMs: number;
  reason?: string;
}
