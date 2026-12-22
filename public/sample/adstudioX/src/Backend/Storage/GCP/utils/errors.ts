import { NextResponse } from "next/server";
import type { GcpErrorCode } from "../types/gcp.types";
import {
  buildJsonErrorResponse,
  maskStorageSecrets,
} from "../../shared/errors";

export class GcpConnectorError extends Error {
  public readonly code: GcpErrorCode;
  public readonly statusCode: number;
  public readonly safeMessage: string;

  constructor(code: GcpErrorCode, statusCode: number, safeMessage: string) {
    super(safeMessage);
    this.name = "GcpConnectorError";
    this.code = code;
    this.statusCode = statusCode;
    this.safeMessage = maskStorageSecrets(safeMessage);
  }
}

function getNumericCode(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const val = (err as { code?: unknown }).code;
    if (typeof val === "number") return val;
  }
  return undefined;
}

export function mapGcsSdkError(err: unknown): GcpConnectorError {
  if (err instanceof GcpConnectorError) {
    return err;
  }

  const httpCode = getNumericCode(err);
  const rawMessage = err instanceof Error ? err.message : "";
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("timed out") ||
    lower.includes("etimedout") ||
    lower.includes("abort") ||
    httpCode === 408 ||
    httpCode === 504
  ) {
    return new GcpConnectorError(
      "TIMEOUT",
      504,
      "Timed out reaching Google Cloud Storage. Check bucket availability and retry."
    );
  }

  if (
    lower.includes("invalid_grant") ||
    lower.includes("pem") ||
    lower.includes("private_key") ||
    lower.includes("could not load the default credentials")
  ) {
    return new GcpConnectorError(
      "INVALID_KEY",
      401,
      "Service account credentials are invalid or missing."
    );
  }

  if (httpCode === 404 || lower.includes("not found") || lower.includes("nosuchbucket")) {
    return new GcpConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "Target GCS bucket was not found in Google Cloud."
    );
  }

  if (httpCode === 401 || httpCode === 403 || lower.includes("permission") || lower.includes("forbidden")) {
    return new GcpConnectorError(
      "PERMISSION_DENIED",
      403,
      "Permission denied accessing this GCS bucket. Verify IAM roles and bucket policies."
    );
  }

  return new GcpConnectorError(
    "PERMISSION_DENIED",
    502,
    "Unable to complete Google Cloud Storage operation."
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  const mapped = err instanceof GcpConnectorError ? err : mapGcsSdkError(err);
  return buildJsonErrorResponse(mapped.code, mapped.statusCode, mapped.safeMessage);
}
