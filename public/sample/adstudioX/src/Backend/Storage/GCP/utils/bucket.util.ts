import { GcpConnectorError } from "./errors";

const BUCKET_REGEX = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const PROJECT_ID_REGEX = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export function validateGcpBucketName(bucketName: string): string {
  const clean = bucketName.trim();
  const lower = clean.toLowerCase();

  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("gs://") ||
    lower.includes("/")
  ) {
    throw new GcpConnectorError(
      "INVALID_INPUT",
      400,
      "Enter a plain GCS bucket name, not a URL or gs:// path."
    );
  }

  if (lower.startsWith("goog") || lower.includes("google") || lower.includes("g00gle")) {
    throw new GcpConnectorError(
      "INVALID_INPUT",
      400,
      'Bucket names cannot start with "goog" or contain "google".'
    );
  }

  if (!BUCKET_REGEX.test(clean) || clean.includes("..") || IPV4_REGEX.test(clean)) {
    throw new GcpConnectorError(
      "INVALID_INPUT",
      400,
      "Bucket name must be 3-63 chars (lowercase letters, numbers, hyphens, underscores, dots)."
    );
  }

  return clean;
}

export function validateGcpProjectId(projectId: string): string {
  const clean = projectId.trim();
  if (!PROJECT_ID_REGEX.test(clean)) {
    throw new GcpConnectorError(
      "INVALID_INPUT",
      400,
      "Project ID must be 6-30 lowercase letters, digits, or hyphens."
    );
  }
  return clean;
}

export function maskGcpIdentifier(value: string): string {
  const clean = value.trim();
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

export function maskServiceAccountEmail(email: string): string {
  const [userPart, domain] = email.trim().split("@");
  if (!userPart || !domain) return "****@****.iam.gserviceaccount.com";
  const prefix = userPart.slice(0, Math.min(4, userPart.length));
  return `${prefix}****@${domain}`;
}
