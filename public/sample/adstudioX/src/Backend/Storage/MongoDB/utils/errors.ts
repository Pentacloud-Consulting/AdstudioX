import { NextResponse } from "next/server";
import type { MongoErrorCode } from "../types/mongodb.types";
import {
  buildJsonErrorResponse,
  maskStorageSecrets,
} from "../../shared/errors";

export class MongoConnectorError extends Error {
  public readonly code: MongoErrorCode;
  public readonly statusCode: number;
  public readonly safeMessage: string;

  constructor(code: MongoErrorCode, statusCode: number, safeMessage: string) {
    super(safeMessage);
    this.name = "MongoConnectorError";
    this.code = code;
    this.statusCode = statusCode;
    this.safeMessage = maskStorageSecrets(safeMessage);
  }
}

export function maskSecretsInText(text: string): string {
  return maskStorageSecrets(text);
}

function getNumericCode(err: unknown): number | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const val = (err as { code?: unknown }).code;
    if (typeof val === "number") return val;
  }
  return undefined;
}

function getErrorName(err: unknown): string {
  if (typeof err === "object" && err !== null && "name" in err) {
    const val = (err as { name?: unknown }).name;
    if (typeof val === "string") return val;
  }
  return "";
}

export function mapDriverError(err: unknown): MongoConnectorError {
  if (err instanceof MongoConnectorError) {
    return err;
  }

  const name = getErrorName(err);
  const driverCode = getNumericCode(err);
  const rawMessage = err instanceof Error ? err.message : "";
  const lower = rawMessage.toLowerCase();

  if (
    driverCode === 18 ||
    driverCode === 8000 ||
    lower.includes("authentication failed") ||
    lower.includes("bad auth") ||
    lower.includes("auth failed")
  ) {
    return new MongoConnectorError(
      "AUTH_FAILED",
      401,
      "Authentication failed for the provided MongoDB credentials."
    );
  }

  if (
    name === "MongoServerSelectionError" ||
    name === "MongoNetworkTimeoutError" ||
    lower.includes("timed out") ||
    lower.includes("etimedout") ||
    lower.includes("server selection")
  ) {
    return new MongoConnectorError(
      "TIMEOUT",
      504,
      "Timed out reaching the MongoDB cluster. Check host reachability and IP allowlist."
    );
  }

  if (
    lower.includes("enotfound") ||
    lower.includes("econnrefused") ||
    lower.includes("querysrv") ||
    lower.includes("blocked")
  ) {
    return new MongoConnectorError(
      "NETWORK_BLOCKED",
      422,
      "Cluster host is unreachable or blocked by network rules."
    );
  }

  if (
    name === "MongoParseError" ||
    lower.includes("invalid connection string") ||
    lower.includes("invalid scheme")
  ) {
    return new MongoConnectorError(
      "INVALID_URI",
      400,
      "The MongoDB connection URI format is invalid."
    );
  }

  return new MongoConnectorError(
    "NETWORK_BLOCKED",
    502,
    "Unable to connect to the target MongoDB cluster."
  );
}

export function toErrorResponse(err: unknown): NextResponse {
  const mapped =
    err instanceof MongoConnectorError ? err : mapDriverError(err);
  return buildJsonErrorResponse(mapped.code, mapped.statusCode, mapped.safeMessage);
}
