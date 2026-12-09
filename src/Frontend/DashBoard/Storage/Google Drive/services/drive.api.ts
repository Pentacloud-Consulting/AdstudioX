import type {
  DriveAuthUrlResponse,
  DriveDisconnectResponse,
  DriveFolderUpdateResponse,
  DriveFoldersListResponse,
  DrivePaginatedLogsResponse,
  DrivePathMapping,
  DrivePathsResponse,
  DriveStatusResponse,
  DriveTestResponse,
  DriveWritePipeline,
} from "../types/drive.types";

interface ApiErrorBody {
  ok?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

export class DriveApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string = "UNKNOWN_ERROR", status: number = 500) {
    super(message);
    this.name = "DriveApiError";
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
    throw new DriveApiError(
      errObj?.message || "Request failed. Please try again.",
      errObj?.code || "REQUEST_FAILED",
      response.status
    );
  }

  if (!data) {
    throw new DriveApiError("Empty response from server.", "INVALID_RESPONSE", 502);
  }

  return data as T;
}

export function fetchGoogleAuthUrl(): Promise<DriveAuthUrlResponse> {
  return requestJson<DriveAuthUrlResponse>("/api/storage/google-drive/auth", {
    method: "GET",
  });
}

export function fetchDriveStatus(refresh: boolean = false): Promise<DriveStatusResponse> {
  const query = refresh ? "?refresh=true" : "";
  return requestJson<DriveStatusResponse>(`/api/storage/google-drive/status${query}`, {
    method: "GET",
  });
}

export function testDriveConnection(): Promise<DriveTestResponse> {
  return requestJson<DriveTestResponse>("/api/storage/google-drive/test", {
    method: "POST",
  });
}

export function disconnectDriveConnector(): Promise<DriveDisconnectResponse> {
  return requestJson<DriveDisconnectResponse>("/api/storage/google-drive/disconnect", {
    method: "DELETE",
  });
}

export function fetchDriveFolders(): Promise<DriveFoldersListResponse> {
  return requestJson<DriveFoldersListResponse>("/api/storage/google-drive/folders", {
    method: "GET",
  });
}

export function updateDriveRootFolder(
  payload:
    | { mode: "auto_create"; folderName: string }
    | { mode: "existing"; folderId: string }
): Promise<DriveFolderUpdateResponse> {
  return requestJson<DriveFolderUpdateResponse>("/api/storage/google-drive/folders", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchDrivePaths(): Promise<DrivePathsResponse> {
  return requestJson<DrivePathsResponse>("/api/storage/google-drive/paths", {
    method: "GET",
  });
}

export function updateDrivePaths(payload: {
  pathMapping?: DrivePathMapping;
  writePipeline?: DriveWritePipeline;
}): Promise<DrivePathsResponse> {
  return requestJson<DrivePathsResponse>("/api/storage/google-drive/paths", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchDriveAuditLogs(
  page: number = 1,
  limit: number = 6
): Promise<DrivePaginatedLogsResponse> {
  return requestJson<DrivePaginatedLogsResponse>(
    `/api/storage/google-drive/logs?page=${page}&limit=${limit}`,
    { method: "GET" }
  );
}
