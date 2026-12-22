import type {
  GcpConnectResponse,
  GcpDisconnectResponse,
  GcpPaginatedLogsResponse,
  GcpPathMapping,
  GcpPathsResponse,
  GcpStatusResponse,
  GcpTestResponse,
  GcpWritePipeline,
} from "../types/gcp.types";

interface ApiErrorBody {
  ok?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

export class GcpApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string = "UNKNOWN_ERROR", status: number = 500) {
    super(message);
    this.name = "GcpApiError";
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
    throw new GcpApiError(
      errObj?.message || "Request failed. Please try again.",
      errObj?.code || "REQUEST_FAILED",
      response.status
    );
  }

  if (!data) {
    throw new GcpApiError("Empty response from server.", "INVALID_RESPONSE", 502);
  }

  return data as T;
}

export type GcpCredentialPayload =
  | {
      storageType?: "gcs" | "firestore";
      authMethod: "grant_access";
      projectId: string;
      bucketName: string;
      firestoreDatabaseId?: string;
      location: string;
      basePrefix: string;
    }
  | {
      storageType?: "gcs" | "firestore";
      authMethod: "service_account_key";
      projectId: string;
      bucketName: string;
      firestoreDatabaseId?: string;
      location: string;
      basePrefix: string;
      serviceAccountKeyJson: string;
    };

export function fetchGcpStatus(refresh: boolean = false): Promise<GcpStatusResponse> {
  const query = refresh ? "?refresh=true" : "";
  return requestJson<GcpStatusResponse>(`/api/storage/gcp/status${query}`, {
    method: "GET",
  });
}

export function testGcpConnection(
  payload: GcpCredentialPayload | { useSaved: true; location?: string; basePrefix?: string }
): Promise<GcpTestResponse> {
  return requestJson<GcpTestResponse>("/api/storage/gcp/test", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function connectGcpConnector(
  payload: GcpCredentialPayload
): Promise<GcpConnectResponse> {
  return requestJson<GcpConnectResponse>("/api/storage/gcp/connect", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function disconnectGcpConnector(): Promise<GcpDisconnectResponse> {
  return requestJson<GcpDisconnectResponse>("/api/storage/gcp/disconnect", {
    method: "DELETE",
  });
}

export function fetchGcpPaths(): Promise<GcpPathsResponse> {
  return requestJson<GcpPathsResponse>("/api/storage/gcp/paths", {
    method: "GET",
  });
}

export function updateGcpPaths(payload: {
  pathMapping?: GcpPathMapping;
  writePipeline?: GcpWritePipeline;
}): Promise<GcpPathsResponse> {
  return requestJson<GcpPathsResponse>("/api/storage/gcp/paths", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchGcpAuditLogs(
  page: number = 1,
  limit: number = 6
): Promise<GcpPaginatedLogsResponse> {
  return requestJson<GcpPaginatedLogsResponse>(
    `/api/storage/gcp/logs?page=${page}&limit=${limit}`,
    { method: "GET" }
  );
}
