import { NextResponse } from "next/server";
import type { AwsErrorCode } from "../types/aws.types";
import {
  buildJsonErrorResponse,
  maskStorageSecrets,
} from "../../shared/errors";

export class AwsConnectorError extends Error {
  public readonly code: AwsErrorCode;
  public readonly statusCode: number;
  public readonly safeMessage: string;

  constructor(code: AwsErrorCode, statusCode: number, safeMessage: string) {
    super(safeMessage);
    this.name = "AwsConnectorError";
    this.code = code;
    this.statusCode = statusCode;
    this.safeMessage = maskStorageSecrets(safeMessage);
  }
}

export function maskAwsSecretsInText(text: string): string {
  return maskStorageSecrets(text);
}

function getSdkStatusCode(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "$metadata" in err) {
    const meta = (err as { $metadata?: { httpStatusCode?: unknown } }).$metadata;
    if (typeof meta?.httpStatusCode === "number") {
      return meta.httpStatusCode;
    }
  }
  return undefined;
}

function getSdkErrorName(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    if ("Code" in err && typeof (err as { Code?: unknown }).Code === "string") {
      return (err as { Code: string }).Code;
    }
    if ("name" in err && typeof (err as { name?: unknown }).name === "string") {
      return (err as { name: string }).name;
    }
  }
  return "";
}

/**
 * Translates AWS SDK v3 S3/STS errors into safe, typed BYOS errors without exposing keys.
 */
export function mapAwsSdkError(
  err: unknown,
  stage: "sts" | "s3" = "s3"
): AwsConnectorError {
  if (err instanceof AwsConnectorError) {
    return err;
  }

  const name = getSdkErrorName(err);
  const httpStatus = getSdkStatusCode(err);
  const rawMessage = err instanceof Error ? err.message : "";
  const lower = `${name} ${rawMessage}`.toLowerCase();

  if (
    name === "TimeoutError" ||
    name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("etimedout") ||
    lower.includes("abort")
  ) {
    return new AwsConnectorError(
      "TIMEOUT",
      504,
      "Timed out communicating with AWS endpoints. Please retry."
    );
  }

  if (
    stage === "sts" &&
    (httpStatus === 403 ||
      lower.includes("accessdenied") ||
      lower.includes("not authorized to perform: sts:assumerole") ||
      lower.includes("invalidclienttokenid") ||
      lower.includes("expiredtoken"))
  ) {
    return new AwsConnectorError(
      "ROLE_ASSUME_FAILED",
      403,
      "Failed to assume the IAM Role. Verify trust policy AWS Account ID and External ID."
    );
  }

  if (
    name === "NoSuchBucket" ||
    name === "NotFound" ||
    httpStatus === 404
  ) {
    return new AwsConnectorError(
      "BUCKET_NOT_FOUND",
      404,
      "Target S3 bucket was not found in your AWS account."
    );
  }

  if (
    name === "PermanentRedirect" ||
    name === "AuthorizationHeaderMalformed" ||
    httpStatus === 301 ||
    lower.includes("permanentredirect") ||
    lower.includes("expecting")
  ) {
    return new AwsConnectorError(
      "REGION_MISMATCH",
      422,
      "Selected AWS region does not match the bucket's actual region."
    );
  }

  if (
    httpStatus === 403 ||
    name === "AccessDenied" ||
    name === "InvalidAccessKeyId" ||
    name === "SignatureDoesNotMatch" ||
    lower.includes("accessdenied") ||
    lower.includes("signature") ||
    lower.includes("invalidaccesskeyid")
  ) {
    return new AwsConnectorError(
      "ACCESS_DENIED",
      403,
      "AWS rejected the provided credentials or IAM permissions for this bucket."
    );
  }

  return new AwsConnectorError(
    stage === "sts" ? "ROLE_ASSUME_FAILED" : "ACCESS_DENIED",
    502,
    "Unable to complete AWS S3 request."
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  const mapped =
    err instanceof AwsConnectorError ? err : mapAwsSdkError(err, "s3");
  return buildJsonErrorResponse(mapped.code, mapped.statusCode, mapped.safeMessage);
}
