export type CrmProvider = "hubspot" | "zoho";

export type CrmSyncDestination = "meta" | "linkedin";

/** Where contacts came from: a connected CRM (OAuth), Zapier webhook, or CSV upload. */
export type CrmSyncSource = CrmProvider | "zapier" | "csv";

export type CrmConnectionStatus = "connected" | "needs_reconnect" | "disconnected";

export type CrmConfigSource = "workspace" | "env" | "none";

export interface CrmAppConfigDoc {
  workspaceId: string;
  provider: CrmProvider;
  clientId: string;
  encryptedClientSecret: string;
  region?: string | null;
  updatedByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CrmPublicConnection {
  provider: CrmProvider;
  status: CrmConnectionStatus;
  accountLabel: string | null;
  connectedByUserId: string | null;
  connectedAt: string | null;
  updatedAt: string | null;
  configured: boolean;
  configSource?: CrmConfigSource;
  clientIdPreview?: string | null;
  region?: string | null;
  lastError?: string | null;
}

export type CrmReportType =
  | "owner_rep"
  | "list"
  | "custom_view"
  | "crm_report"
  | "zapier"
  | "csv_file"
  | "all";

export type CrmImportSourceKind = "crm_report" | "csv_file" | "zapier";

export interface CrmReportDescriptor {
  reportId: string;
  provider: CrmSyncSource;
  reportName: string;
  reportType: CrmReportType;
  leadCount: number | null;
  subtitle?: string;
  importedCount?: number;
  lastImportedAt?: string | null;
}

export interface CrmFieldDefinition {
  key: string;
  label: string;
  type?: string;
  sampleValue?: string;
}

export interface CrmImportedLeadRecord {
  id: string;
  workspaceId: string;
  provider: CrmSyncSource;
  sourceKind?: CrmImportSourceKind;
  reportId: string;
  reportName: string;
  externalLeadId: string;
  email?: string | null;
  displayName?: string | null;
  fields: Record<string, string>;
  importedAt: string;
  updatedAt: string;
}

export interface CrmReportImportRecord {
  id: string;
  workspaceId: string;
  provider: CrmSyncSource;
  sourceKind?: CrmImportSourceKind;
  reportId: string;
  reportName: string;
  reportType: CrmReportType;
  importedCount: number;
  availableFields: CrmFieldDefinition[];
  selectedColumns: string[];
  lastSyncedAt: string;
  updatedAt: string;
}

export interface CrmImportHistoryRecord {
  id: string;
  workspaceId: string;
  provider: CrmSyncSource;
  sourceKind: CrmImportSourceKind;
  reportId: string;
  reportName: string;
  reportType: CrmReportType;
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
  importedAt: string;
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
  provider: CrmSyncSource;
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
  provider: CrmSyncSource;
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
    | "invalid_request"
    | "unauthorized"
    | "rate_limited";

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

