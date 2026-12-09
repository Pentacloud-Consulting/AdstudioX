import path from "path";
import type { CollectionMapping, WriteSettings } from "../types/mongodb.types";

export const CONNECT_TIMEOUT_MS = 8000;
export const SERVER_SELECTION_TIMEOUT_MS = 8000;
export const HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;

export const ENCRYPTION_KEY_BYTE_LENGTH = 32;
export const ENCRYPTION_KEY_VERSION = 1;

export const DEFAULT_COLLECTION_MAPPING: CollectionMapping = {
  postDrafts: "post_drafts",
  sentimentScores: "sentiment_scores",
  reports: "reports",
};

export const DEFAULT_WRITE_SETTINGS: WriteSettings = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  batchSize: 50,
  retryCount: 3,
};

export const CONTROL_PLANE_DB_NAME =
  process.env.CONTROL_PLANE_DB_NAME || "adstudiox_control_plane";

export const CONTROL_PLANE_COLLECTIONS = {
  connectors: "byos_connectors",
  auditLogs: "byos_audit_logs",
} as const;

export const LOCAL_VAULT_FILE_PATH = path.join(
  process.cwd(),
  ".data",
  "byos-mongodb-vault.json"
);
