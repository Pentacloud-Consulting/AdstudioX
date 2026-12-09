import type {
  CollectionMapping,
  CollectionsResponse,
  ConnectResponse,
  DisconnectResponse,
  PaginatedLogsResponse,
  StatusResponse,
  TestResponse,
  WriteSettings,
} from "../types/mongodb.types";

interface ApiErrorBody {
  ok?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

export class MongoApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string = "UNKNOWN_ERROR", status: number = 500) {
    super(message);
    this.name = "MongoApiError";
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
    throw new MongoApiError(
      errObj?.message || "Request failed. Please try again.",
      errObj?.code || "REQUEST_FAILED",
      response.status
    );
  }

  if (!data) {
    throw new MongoApiError("Empty response from server.", "INVALID_RESPONSE", 502);
  }

  return data as T;
}

export function fetchConnectorStatus(refresh: boolean = false): Promise<StatusResponse> {
  const query = refresh ? "?refresh=true" : "";
  return requestJson<StatusResponse>(`/api/storage/mongodb/status${query}`, {
    method: "GET",
  });
}

export function testMongoConnection(payload: {
  uri?: string;
  dbName?: string;
}): Promise<TestResponse> {
  return requestJson<TestResponse>("/api/storage/mongodb/test", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function connectMongoConnector(payload: {
  uri: string;
  dbName: string;
  collectionMapping?: CollectionMapping;
}): Promise<ConnectResponse> {
  return requestJson<ConnectResponse>("/api/storage/mongodb/connect", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function disconnectMongoConnector(): Promise<DisconnectResponse> {
  return requestJson<DisconnectResponse>("/api/storage/mongodb/disconnect", {
    method: "DELETE",
  });
}

export function fetchCollectionSettings(): Promise<CollectionsResponse> {
  return requestJson<CollectionsResponse>("/api/storage/mongodb/collections", {
    method: "GET",
  });
}

export function updateCollectionSettings(payload: {
  collectionMapping?: CollectionMapping;
  writeSettings?: WriteSettings;
}): Promise<CollectionsResponse> {
  return requestJson<CollectionsResponse>("/api/storage/mongodb/collections", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchAuditLogs(
  page: number = 1,
  limit: number = 8
): Promise<PaginatedLogsResponse> {
  return requestJson<PaginatedLogsResponse>(
    `/api/storage/mongodb/logs?page=${page}&limit=${limit}`,
    { method: "GET" }
  );
}
