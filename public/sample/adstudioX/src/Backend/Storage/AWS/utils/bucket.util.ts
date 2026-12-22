import type { S3FileFormat } from "../types/aws.types";
import { AwsConnectorError } from "./errors";

const BUCKET_REGEX = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const ROLE_ARN_REGEX =
  /^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]{1,128}$/;

export function validateBucketName(bucketName: string): string {
  const clean = bucketName.trim();
  if (
    !BUCKET_REGEX.test(clean) ||
    clean.includes("..") ||
    IPV4_REGEX.test(clean)
  ) {
    throw new AwsConnectorError(
      "INVALID_INPUT",
      400,
      "Bucket name must be 3-63 chars (lowercase letters, numbers, dots, hyphens)."
    );
  }
  return clean;
}

export function validateRoleArn(roleArn: string): string {
  const clean = roleArn.trim();
  if (!ROLE_ARN_REGEX.test(clean)) {
    throw new AwsConnectorError(
      "INVALID_INPUT",
      400,
      "Role ARN must match arn:aws:iam::<12-digit-account-id>:role/<role-name>."
    );
  }
  return clean;
}

/**
 * Masks the middle characters/segments of an S3 bucket name (e.g. my-****-bucket).
 */
export function maskBucketName(bucketName: string): string {
  const clean = bucketName.trim();
  if (clean.includes("-")) {
    const parts = clean.split("-");
    if (parts.length >= 3) {
      return `${parts[0]}-****-${parts[parts.length - 1]}`;
    }
    return `${parts[0].slice(0, 3)}****-${parts[1]}`;
  }
  if (clean.length <= 6) {
    return `${clean.slice(0, 2)}****`;
  }
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

/**
 * Masks an AWS Access Key ID or Role ARN safely for telemetry display.
 */
export function maskCredentialHint(
  authMethod: "iam_role" | "access_keys",
  identifier: string
): string {
  const clean = identifier.trim();
  if (authMethod === "iam_role") {
    const parts = clean.split(":");
    if (parts.length >= 6) {
      const acct = parts[4] ?? "";
      const maskedAcct =
        acct.length === 12 ? `${acct.slice(0, 3)}******${acct.slice(-3)}` : "************";
      return `arn:aws:iam::${maskedAcct}:${parts.slice(5).join(":")}`;
    }
    return "arn:aws:iam::************:role/****";
  }

  if (clean.length <= 8) return "AKIA************";
  return `${clean.slice(0, 4)}************${clean.slice(-4)}`;
}

/**
 * Normalizes S3 prefixes so slashes never duplicate or start with a leading slash.
 */
export function normalizeS3Prefix(prefix: string): string {
  const collapsed = prefix
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/{2,}/g, "/");

  if (!collapsed) return "";
  return collapsed.endsWith("/") ? collapsed : `${collapsed}/`;
}

/**
 * Builds deterministic date-partitioned S3 keys like adstudiox/drafts/2026/12/08/{id}.json.
 */
export function buildDatePartitionedS3Key(params: {
  basePrefix: string;
  subPrefix: string;
  recordId: string;
  fileFormat: S3FileFormat;
  date?: Date;
}): string {
  const now = params.date ?? new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");

  const base = normalizeS3Prefix(params.basePrefix);
  const sub = normalizeS3Prefix(params.subPrefix);
  const safeId = params.recordId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = params.fileFormat === "jsonl" ? "jsonl" : "json";

  return `${base}${sub}${yyyy}/${mm}/${dd}/${safeId}.${ext}`;
}
