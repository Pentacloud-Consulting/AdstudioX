import type {
  AwsConnectResponse,
  AwsDisconnectResponse,
  AwsPaginatedLogsResponse,
  AwsPathMapping,
  AwsPathsResponse,
  AwsStatusResponse,
  AwsTestResponse,
  AwsWritePipeline,
} from "../types/aws.types";

interface ApiErrorBody {
  ok?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

export class AwsApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string = "UNKNOWN_ERROR", status: number = 500) {
    super(message);
    this.name = "AwsApiError";
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => null)) as
    | (T & ApiErrorBody)
    | ApiErrorBody
    | null;

  if (!response.ok) {
    const errObj = data && "error" in data ? data.error : undefined;
    throw new AwsApiError(
      errObj?.message || "Request failed. Please try again.",
      errObj?.code || "REQUEST_FAILED",
      response.status
    );
  }

  if (!data) {
    throw new AwsApiError("Empty response from server.", "INVALID_RESPONSE", 502);
  }

  return data as T;
}

export type AwsCredentialPayload =
  | {
      storageType?: "s3" | "dynamodb";
      authMethod: "iam_role";
      bucketName: string;
      tableName?: string;
      region: string;
      basePrefix: string;
      roleArn: string;
    }
  | {
      storageType?: "s3" | "dynamodb";
      authMethod: "access_keys";
      bucketName: string;
      tableName?: string;
      region: string;
      basePrefix: string;
      accessKeyId: string;
      secretAccessKey: string;
    };

export function fetchAwsStatus(refresh: boolean = false): Promise<AwsStatusResponse> {
  const query = refresh ? "?refresh=true" : "";
  return requestJson<AwsStatusResponse>(`/api/storage/aws/status${query}`, {
    method: "GET",
  });
}

export function testAwsConnection(
  payload: AwsCredentialPayload | { useSaved: true; region?: string; basePrefix?: string }
): Promise<AwsTestResponse> {
  return requestJson<AwsTestResponse>("/api/storage/aws/test", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function connectAwsConnector(
  payload: AwsCredentialPayload
): Promise<AwsConnectResponse> {
  return requestJson<AwsConnectResponse>("/api/storage/aws/connect", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function disconnectAwsConnector(): Promise<AwsDisconnectResponse> {
  return requestJson<AwsDisconnectResponse>("/api/storage/aws/disconnect", {
    method: "DELETE",
  });
}

export function fetchAwsPaths(): Promise<AwsPathsResponse> {
  return requestJson<AwsPathsResponse>("/api/storage/aws/paths", {
    method: "GET",
  });
}

export function updateAwsPaths(payload: {
  pathMapping?: AwsPathMapping;
  writePipeline?: AwsWritePipeline;
}): Promise<AwsPathsResponse> {
  return requestJson<AwsPathsResponse>("/api/storage/aws/paths", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchAwsAuditLogs(
  page: number = 1,
  limit: number = 6
): Promise<AwsPaginatedLogsResponse> {
  return requestJson<AwsPaginatedLogsResponse>(
    `/api/storage/aws/logs?page=${page}&limit=${limit}`,
    { method: "GET" }
  );
}
