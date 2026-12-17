import path from "path";
import { getPublicAppOrigin } from "@/Backend/Config/env";
import type { DrivePathMapping, DriveWritePipeline } from "../types/drive.types";

export const DRIVE_REQUEST_TIMEOUT_MS = 8000;
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const ACCESS_TOKEN_REFRESH_BUFFER_MS = 3 * 60 * 1000; // 3 minutes
export const HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;

export const DRIVE_REQUIRED_SCOPE =
  "https://www.googleapis.com/auth/drive.file";

export const DRIVE_OAUTH_SCOPES = [
  DRIVE_REQUIRED_SCOPE,
  "openid",
  "email",
  "profile",
];

export const DEFAULT_ROOT_FOLDER_NAME = "adstudioX";

export const DEFAULT_DRIVE_PATH_MAPPING: DrivePathMapping = {
  draftsFolder: "drafts",
  sentimentFolder: "sentiment",
  reportsFolder: "reports",
  datePartitioning: true,
};

export const DEFAULT_DRIVE_WRITE_PIPELINE: DriveWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
};

export const CONTROL_PLANE_COLLECTIONS = {
  connectors: "byos_gdrive_connectors",
  oauthStates: "byos_gdrive_oauth_states",
  auditLogs: "byos_gdrive_audit_logs",
} as const;

export const LOCAL_VAULT_FILE_PATH = path.join(
  process.cwd(),
  ".data",
  "byos-gdrive-vault.json"
);

export const DRIVE_DASHBOARD_RETURN_PATH = "/dashboard?tab=google-drive";

export function getGoogleOAuthConfig(requestOrigin?: string): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} {
  const envRedirect = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || "";
  const isLocalEnvRedirect =
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(envRedirect);
  const useEnvRedirect =
    Boolean(envRedirect) &&
    !(process.env.NODE_ENV === "production" && isLocalEnvRedirect);

  const dynamicRedirect =
    requestOrigin && /^https?:\/\//i.test(requestOrigin.trim())
      ? `${getPublicAppOrigin(requestOrigin)}/api/storage/google-drive/callback`
      : null;

  return {
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || "",
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || "",
    redirectUri:
      (useEnvRedirect ? envRedirect : null) ||
      dynamicRedirect ||
      `${getPublicAppOrigin()}/api/storage/google-drive/callback`,
  };
}
