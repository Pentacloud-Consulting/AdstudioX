import { NextResponse } from "next/server";
import type { DriveErrorCode } from "../types/drive.types";
import {
  buildJsonErrorResponse,
  maskStorageSecrets,
} from "../../shared/errors";

export class DriveConnectorError extends Error {
  public readonly code: DriveErrorCode;
  public readonly statusCode: number;
  public readonly safeMessage: string;

  constructor(code: DriveErrorCode, statusCode: number, safeMessage: string) {
    super(safeMessage);
    this.name = "DriveConnectorError";
    this.code = code;
    this.statusCode = statusCode;
    this.safeMessage = maskStorageSecrets(safeMessage);
  }
}

function getHttpStatus(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null) {
    if ("code" in err && typeof (err as { code?: unknown }).code === "number") {
      return (err as { code: number }).code;
    }
    if ("status" in err && typeof (err as { status?: unknown }).status === "number") {
      return (err as { status: number }).status;
    }
    if (
      "response" in err &&
      typeof (err as { response?: { status?: unknown } }).response?.status === "number"
    ) {
      return (err as { response: { status: number } }).response.status;
    }
  }
  return undefined;
}

export function isInvalidGrantError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  const respData =
    typeof err === "object" &&
    err !== null &&
    "response" in err &&
    typeof (err as { response?: { data?: unknown } }).response?.data === "object"
      ? JSON.stringify((err as { response: { data: unknown } }).response.data).toLowerCase()
      : "";

  return msg.includes("invalid_grant") || respData.includes("invalid_grant");
}

export function isTransientRetryableDriveError(err: unknown): boolean {
  const status = getHttpStatus(err);
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  return (
    status === 429 ||
    (status !== undefined && status >= 500 && status < 600) ||
    msg.includes("userratelimitexceeded") ||
    msg.includes("ratelimitexceeded") ||
    msg.includes("timed out")
  );
}

export function mapDriveApiError(err: unknown): DriveConnectorError {
  if (err instanceof DriveConnectorError) {
    return err;
  }

  if (isInvalidGrantError(err)) {
    return new DriveConnectorError(
      "REAUTH_REQUIRED",
      401,
      "Google Drive authorization expired or was revoked. Please reconnect your Google account."
    );
  }

  const status = getHttpStatus(err);
  const msg = err instanceof Error ? err.message.toLowerCase() : "";

  if (
    msg.includes("timed out") ||
    msg.includes("etimedout") ||
    msg.includes("abort") ||
    status === 408 ||
    status === 504
  ) {
    return new DriveConnectorError(
      "TIMEOUT",
      504,
      "Timed out communicating with Google Drive. Please retry."
    );
  }

  if (status === 404 || msg.includes("notfound") || msg.includes("file not found")) {
    return new DriveConnectorError(
      "FOLDER_NOT_FOUND",
      404,
      "The configured Google Drive folder was not found or was moved to trash."
    );
  }

  if (
    status === 429 ||
    msg.includes("storagequotaexceeded") ||
    msg.includes("userratelimitexceeded") ||
    msg.includes("ratelimitexceeded") ||
    msg.includes("quota")
  ) {
    return new DriveConnectorError(
      "QUOTA_EXCEEDED",
      429,
      "Google Drive API rate or storage quota exceeded. Please try again shortly."
    );
  }

  if (status === 401 || status === 403 || msg.includes("insufficient")) {
    return new DriveConnectorError(
      "SCOPE_MISSING",
      403,
      "Missing Google Drive permissions. Reconnect and grant drive.file access."
    );
  }

  return new DriveConnectorError(
    "FOLDER_NOT_FOUND",
    502,
    "Unable to complete Google Drive request."
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  const mapped =
    err instanceof DriveConnectorError ? err : mapDriveApiError(err);
  return buildJsonErrorResponse(mapped.code, mapped.statusCode, mapped.safeMessage);
}
