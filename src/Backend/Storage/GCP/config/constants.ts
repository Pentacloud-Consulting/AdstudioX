import path from "path";
import type { GcpPathMapping, GcpWritePipeline } from "../types/gcp.types";

export const GCS_REQUEST_TIMEOUT_MS = 8000;
export const GCS_CLIENT_CACHE_TTL_MS = 55 * 60 * 1000;
export const HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;

export const VERIFICATION_LABEL_KEY = "adstudiox-verify";

export const ALLOWED_GCP_LOCATIONS = [
  "US",
  "EU",
  "ASIA",
  "us-central1",
  "us-east1",
  "us-east4",
  "us-west1",
  "us-west2",
  "europe-west1",
  "europe-west2",
  "europe-west3",
  "asia-south1",
  "asia-southeast1",
  "asia-northeast1",
  "australia-southeast1",
] as const;

export const DEFAULT_PATH_MAPPING: GcpPathMapping = {
  basePrefix: "adstudiox/",
  draftsPrefix: "drafts/",
  sentimentPrefix: "sentiment/",
  reportsPrefix: "reports/",
};

export const DEFAULT_WRITE_PIPELINE: GcpWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
  encryptionMode: "google_managed",
  kmsKeyName: "",
};

export const CONTROL_PLANE_COLLECTIONS = {
  connectors: "byos_gcp_connectors",
  auditLogs: "byos_gcp_audit_logs",
  verificationTokens: "byos_gcp_verification_tokens",
} as const;

export const LOCAL_VAULT_FILE_PATH = path.join(
  process.cwd(),
  ".data",
  "byos-gcp-vault.json"
);

export function getPlatformServiceAccountEmail(): string {
  const configured = process.env.GCP_PLATFORM_SERVICE_ACCOUNT_EMAIL?.trim();
  if (configured && configured.includes("@")) {
    return configured;
  }
  return "adstudiox-byos@adstudiox-platform.iam.gserviceaccount.com";
}
