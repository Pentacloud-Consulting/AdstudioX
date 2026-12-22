import path from "path";
import type { AwsPathMapping, AwsWritePipeline } from "../types/aws.types";

export const AWS_REQUEST_TIMEOUT_MS = 8000;
export const STS_CREDENTIAL_REFRESH_BUFFER_MS = 5 * 60 * 1000;
export const STS_SESSION_DURATION_SECONDS = 3600;
export const HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;

export const ALLOWED_AWS_REGIONS = [
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "ap-south-1",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-northeast-1",
  "eu-west-1",
  "eu-west-2",
  "eu-central-1",
  "ca-central-1",
  "sa-east-1",
] as const;

export const DEFAULT_PATH_MAPPING: AwsPathMapping = {
  basePrefix: "adstudiox/",
  draftsPrefix: "drafts/",
  sentimentPrefix: "sentiment/",
  reportsPrefix: "reports/",
};

export const DEFAULT_WRITE_PIPELINE: AwsWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
  sseMode: "AES256",
  kmsKeyArn: "",
};

export const CONTROL_PLANE_COLLECTIONS = {
  connectors: "byos_aws_connectors",
  auditLogs: "byos_aws_audit_logs",
  externalIds: "byos_aws_external_ids",
} as const;

export const LOCAL_VAULT_FILE_PATH = path.join(
  process.cwd(),
  ".data",
  "byos-aws-vault.json"
);

export function getPlatformAwsAccountId(): string {
  const configured = process.env.AWS_PLATFORM_ACCOUNT_ID?.trim();
  if (configured && /^\d{12}$/.test(configured)) {
    return configured;
  }
  return "123456789012";
}
