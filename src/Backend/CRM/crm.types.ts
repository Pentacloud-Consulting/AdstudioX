export type CrmProvider = "hubspot" | "zoho";

export type CrmSyncDestination = "meta" | "linkedin";

export type CrmConnectionStatus = "connected" | "needs_reconnect" | "disconnected";

export interface CrmPublicConnection {
  provider: CrmProvider;
  status: CrmConnectionStatus;
  accountLabel: string | null;
  connectedByUserId: string | null;
  connectedAt: string | null;
  updatedAt: string | null;
  configured: boolean;
  region?: string | null;
  lastError?: string | null;
}

export interface CrmContactList {
  id: string;
  provider: CrmProvider;
  name: string;
  estimatedCount: number | null;
  listType: string;
}

export interface CrmOAuthStateRecord {
  stateHash: string;
  workspaceId: string;
  userId: string;
  provider: CrmProvider;
  redirectUri: string;
  region?: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface CrmConnectionDoc {
  workspaceId: string;
  provider: CrmProvider;
  status: CrmConnectionStatus;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: Date | null;
  accountLabel: string | null;
  apiBaseUrl?: string | null;
  region?: string | null;
  connectedByUserId: string;
  lastError?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CrmAudienceSyncResult {
  provider: CrmProvider;
  destination: CrmSyncDestination;
  audienceName: string;
  remoteAudienceId: string;
  fetchedCount: number;
  validHashedCount: number;
  skippedInvalidCount: number;
  succeededCount: number;
  failedCount: number;
  syncedAt: string;
}

/**
 * Zero-retention sync audit metadata. Never contains emails, names, or hashes.
 */
export interface CrmSyncHistoryRecord {
  id: string;
  workspaceId: string;
  provider: CrmProvider;
  listId: string;
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
  remoteAudienceId: string;
  fetchedCount: number;
  validHashedCount: number;
  skippedInvalidCount: number;
  succeededCount: number;
  failedCount: number;
  syncedAt: string;
}

export class CrmServiceError extends Error {
  readonly status: number;
  readonly code:
    | "not_configured"
    | "not_connected"
    | "oauth_invalid"
    | "token_expired"
    | "provider_rejected"
    | "destination_not_connected"
    | "invalid_request";

  constructor(
    status: number,
    code: CrmServiceError["code"],
    message: string
  ) {
    super(message);
    this.name = "CrmServiceError";
    this.status = status;
    this.code = code;
  }
}

