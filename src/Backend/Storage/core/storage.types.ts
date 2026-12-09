import { maskStorageSecrets } from "../shared/errors";

export type StorageProvider =
  | "mongodb"
  | "s3"
  | "dynamodb"
  | "gcs"
  | "firestore"
  | "drive"
  | "test-mongo";

export type PayloadKind = "draft" | "sentiment" | "report";

export type StoragePayload = Record<string, unknown>;

export interface WriteMeta {
  workspaceId: string;
  id: string;
  timestamp?: string;
}

export interface BatchWriteItem {
  payload: StoragePayload;
  meta: WriteMeta;
}

export interface StorageCheckItem {
  name: string;
  passed: boolean;
  message: string;
}

export interface TestResult {
  ok: boolean;
  provider: StorageProvider;
  latencyMs: number;
  message: string;
  checks?: StorageCheckItem[];
}

export interface WriteResult {
  ok: boolean;
  provider: StorageProvider;
  kind: PayloadKind;
  id: string;
  skipped?: boolean;
  reason?: string;
  destination?: string;
  attempts: number;
  latencyMs: number;
}

export interface HealthResult {
  ok: boolean;
  provider: StorageProvider;
  status:
    | "healthy"
    | "degraded"
    | "reauth_required"
    | "disconnected"
    | "error";
  latencyMs: number | null;
  checkedAt: string;
  message: string;
}

export type StorageErrorCode =
  | "NO_CONNECTOR"
  | "AUTH_FAILED"
  | "WRITE_FAILED"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "REAUTH_REQUIRED"
  | "INVALID_CONFIG";

export class StorageError extends Error {
  public readonly code: StorageErrorCode;
  public readonly statusCode: number;
  public readonly provider?: StorageProvider;
  public readonly retryable: boolean;

  constructor(params: {
    code: StorageErrorCode;
    message: string;
    statusCode?: number;
    provider?: StorageProvider;
    retryable?: boolean;
  }) {
    // Enforce zero-retention & secret masking on every error message
    super(redactPayloadAndSecrets(params.message));
    this.name = "StorageError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? mapErrorCodeToHttpStatus(params.code);
    this.provider = params.provider;
    this.retryable =
      params.retryable ??
      (params.code === "TIMEOUT" || params.code === "RATE_LIMITED");
  }
}

export function mapErrorCodeToHttpStatus(code: StorageErrorCode): number {
  switch (code) {
    case "NO_CONNECTOR":
      return 404;
    case "AUTH_FAILED":
    case "REAUTH_REQUIRED":
      return 401;
    case "TIMEOUT":
      return 504;
    case "RATE_LIMITED":
      return 429;
    case "INVALID_CONFIG":
      return 400;
    case "WRITE_FAILED":
    default:
      return 502;
  }
}

export function redactPayloadAndSecrets(message: string): string {
  const masked = maskStorageSecrets(message);
  return masked.replace(
    /("?(?:payload|body|content|text|caption|comment|draft|data)"?\s*[:=]\s*)(?:\{[\s\S]*?\}|\[[\s\S]*?\]|"[^"]{24,}")/gi,
    "$1[REDACTED_PAYLOAD]"
  );
}

export interface StorageAdapter {
  readonly provider: StorageProvider;
  testConnection(): Promise<TestResult>;
  write(
    kind: PayloadKind,
    payload: StoragePayload,
    meta: WriteMeta
  ): Promise<WriteResult>;
  writeBatch(
    kind: PayloadKind,
    items: BatchWriteItem[]
  ): Promise<WriteResult[]>;
  health(): Promise<HealthResult>;
  close(): Promise<void>;
}

export interface AdapterFactoryContext {
  workspaceId: string;
  provider: StorageProvider;
  fingerprint: string;
}

export type StorageAdapterFactory = (
  ctx: AdapterFactoryContext
) => Promise<StorageAdapter> | StorageAdapter;

export interface RouterAuditSummary {
  workspaceId: string;
  provider: StorageProvider;
  kind: PayloadKind;
  count: number;
  status: "success" | "failed";
  latencyMs: number;
  errorCode?: StorageErrorCode;
  timestamp: string;
}
