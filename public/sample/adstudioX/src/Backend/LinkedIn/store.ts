import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { LinkedInAppKey } from "./config";
import { mongoLinkedInStore } from "./mongo-store";

/**
 * LinkedIn store interface & resolver.
 * Production uses MongoDB (`mongoLinkedInStore`); the local JSON file store is
 * strictly restricted to non-production development/testing with LINKEDIN_STORE=file.
 */

export type LinkedInConnectionStatus = "connected" | "needs_reconnect";
export type LinkedInAudienceType = "contact_list" | "company_list";

export interface LinkedInAudienceMetadataRecord {
  segmentId: string;
  workspaceId: string;
  adAccountId: string;
  audienceType: LinkedInAudienceType;
  name: string;
  createdByUserId?: string;
  createdAt: string;
  updatedAt: string;
  totalReceived: number;
  totalValid: number;
  totalSkippedInvalid: number;
  totalSucceeded: number;
  totalFailed: number;
}

export interface SaveAudienceMetadataInput {
  segmentId: string;
  workspaceId: string;
  adAccountId: string;
  audienceType: LinkedInAudienceType;
  name: string;
  createdByUserId?: string;
}

export interface IncrementAudienceCountsInput {
  received: number;
  valid: number;
  skippedInvalid: number;
  succeeded: number;
  failed: number;
}

export interface LinkedInConnectionRecord {
  id: string;
  workspaceId: string;
  appKey: LinkedInAppKey;
  connectedByUserId?: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  createdAt: string;
  updatedAt: string;
  refreshedAt: string | null;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string | null;
  grantedScopes: string[];
  status: LinkedInConnectionStatus;
  lastError?: string | null;
  personUrn?: string | null;
}

export interface LinkedInAdAccountRecord {
  id: string;
  connectionId: string;
  workspaceId: string;
  accountId: string;
  urn: string;
  name: string;
  status: string;
  currency: string;
  updatedAt: string;
}

export interface UpsertLinkedInConnectionInput {
  workspaceId: string;
  appKey: LinkedInAppKey;
  connectedByUserId?: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string | null;
  grantedScopes: string[];
  status?: LinkedInConnectionStatus;
  lastError?: string | null;
  refreshedAt?: string | null;
  personUrn?: string | null;
}

export interface SaveAdAccountInput {
  accountId: string;
  urn: string;
  name: string;
  status: string;
  currency: string;
}

export interface LinkedInOrganizationPageRecord {
  id: string;
  connectionId: string;
  workspaceId: string;
  organizationId: string;
  urn: string;
  name: string;
  vanityName?: string | null;
  logoUrl?: string | null;
  role: string;
  updatedAt: string;
}

export interface SaveOrganizationPageInput {
  organizationId: string;
  urn: string;
  name: string;
  vanityName?: string | null;
  logoUrl?: string | null;
  role: string;
}

export interface LinkedInStore {
  upsertConnection(
    input: UpsertLinkedInConnectionInput
  ): Promise<LinkedInConnectionRecord>;
  replaceAdAccountsForConnection(
    connectionId: string,
    workspaceId: string,
    accounts: SaveAdAccountInput[]
  ): Promise<LinkedInAdAccountRecord[]>;
  getConnectionByWorkspace(
    workspaceId: string,
    appKey?: LinkedInAppKey
  ): Promise<LinkedInConnectionRecord | null>;
  getAdAccountsByWorkspace(
    workspaceId: string
  ): Promise<LinkedInAdAccountRecord[]>;
  findConnectionsEligibleForRefresh(
    appKey: LinkedInAppKey,
    minAgeDays?: number,
    now?: Date,
    limit?: number
  ): Promise<LinkedInConnectionRecord[]>;
  claimConnectionForRefresh?(
    connectionId: string,
    lockDurationMs?: number,
    now?: Date
  ): Promise<boolean>;
  releaseConnectionRefreshLock?(connectionId: string): Promise<void>;
  markConnectionNeedsReconnect(
    connectionId: string,
    lastError?: string
  ): Promise<void>;
  deleteWorkspaceLinkedInData(
    workspaceId: string,
    appKey?: LinkedInAppKey
  ): Promise<{ deletedConnections: number; deletedAccounts: number }>;
  saveAudienceMetadata(
    input: SaveAudienceMetadataInput
  ): Promise<LinkedInAudienceMetadataRecord>;
  getAudienceMetadata(
    workspaceId: string,
    segmentId: string
  ): Promise<LinkedInAudienceMetadataRecord | null>;
  incrementAudienceCounts(
    workspaceId: string,
    segmentId: string,
    delta: IncrementAudienceCountsInput
  ): Promise<LinkedInAudienceMetadataRecord | null>;
  replaceOrganizationPagesForConnection(
    connectionId: string,
    workspaceId: string,
    pages: SaveOrganizationPageInput[]
  ): Promise<LinkedInOrganizationPageRecord[]>;
  getOrganizationPagesByWorkspace(
    workspaceId: string
  ): Promise<LinkedInOrganizationPageRecord[]>;
}

interface StoreFileData {
  connections: Array<LinkedInConnectionRecord & { refreshLockedUntil?: string | null }>;
  adAccounts: LinkedInAdAccountRecord[];
  audiences?: LinkedInAudienceMetadataRecord[];
  organizationPages?: LinkedInOrganizationPageRecord[];
}

const DEFAULT_STORE_PATH = path.join(
  process.cwd(),
  ".data",
  "linkedin-store.json"
);

export function createFileLinkedInStore(
  filePath: string = DEFAULT_STORE_PATH
): LinkedInStore {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Local file LinkedIn store is disabled in production. Configure MongoDB."
    );
  }

  async function readData(): Promise<StoreFileData> {
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<StoreFileData>;
      return {
        connections: Array.isArray(parsed.connections) ? parsed.connections : [],
        adAccounts: Array.isArray(parsed.adAccounts) ? parsed.adAccounts : [],
        audiences: Array.isArray(parsed.audiences) ? parsed.audiences : [],
        organizationPages: Array.isArray(parsed.organizationPages)
          ? parsed.organizationPages
          : [],
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return {
          connections: [],
          adAccounts: [],
          audiences: [],
          organizationPages: [],
        };
      }
      throw err;
    }
  }

  async function writeData(data: StoreFileData): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
  }

  return {
    async upsertConnection(input) {
      const data = await readData();
      const now = new Date().toISOString();
      const idx = data.connections.findIndex(
        (c) => c.workspaceId === input.workspaceId && c.appKey === input.appKey
      );

      if (idx >= 0) {
        const existing = data.connections[idx];
        const updated: LinkedInConnectionRecord & {
          refreshLockedUntil?: string | null;
        } = {
          ...existing,
          connectedByUserId:
            input.connectedByUserId ?? existing.connectedByUserId,
          encryptedAccessToken: input.encryptedAccessToken,
          encryptedRefreshToken: input.encryptedRefreshToken,
          updatedAt: now,
          refreshedAt:
            input.refreshedAt !== undefined
              ? input.refreshedAt
              : existing.refreshedAt,
          accessTokenExpiresAt: input.accessTokenExpiresAt,
          refreshTokenExpiresAt: input.refreshTokenExpiresAt,
          grantedScopes: input.grantedScopes,
          status: input.status ?? "connected",
          lastError: input.lastError ?? null,
          refreshLockedUntil: null,
          personUrn:
            input.personUrn !== undefined
              ? input.personUrn
              : existing.personUrn ?? null,
        };
        data.connections[idx] = updated;
        await writeData(data);
        return updated;
      }

      const created: LinkedInConnectionRecord = {
        id: crypto.randomUUID(),
        workspaceId: input.workspaceId,
        appKey: input.appKey,
        connectedByUserId: input.connectedByUserId,
        encryptedAccessToken: input.encryptedAccessToken,
        encryptedRefreshToken: input.encryptedRefreshToken,
        createdAt: now,
        updatedAt: now,
        refreshedAt: input.refreshedAt ?? null,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
        refreshTokenExpiresAt: input.refreshTokenExpiresAt,
        grantedScopes: input.grantedScopes,
        status: input.status ?? "connected",
        lastError: input.lastError ?? null,
        personUrn: input.personUrn ?? null,
      };
      data.connections.push(created);
      await writeData(data);
      return created;
    },

    async replaceAdAccountsForConnection(connectionId, workspaceId, accounts) {
      const data = await readData();
      const now = new Date().toISOString();

      data.adAccounts = data.adAccounts.filter(
        (a) => a.connectionId !== connectionId
      );

      const nextAccounts: LinkedInAdAccountRecord[] = accounts.map((acc) => ({
        id: crypto.randomUUID(),
        connectionId,
        workspaceId,
        accountId: acc.accountId,
        urn: acc.urn,
        name: acc.name,
        status: acc.status,
        currency: acc.currency,
        updatedAt: now,
      }));

      data.adAccounts.push(...nextAccounts);
      await writeData(data);
      return nextAccounts;
    },

    async getConnectionByWorkspace(workspaceId, appKey = "ads") {
      const data = await readData();
      return (
        data.connections.find(
          (c) => c.workspaceId === workspaceId && c.appKey === appKey
        ) ?? null
      );
    },

    async getAdAccountsByWorkspace(workspaceId) {
      const data = await readData();
      return data.adAccounts.filter((a) => a.workspaceId === workspaceId);
    },

    async findConnectionsEligibleForRefresh(
      appKey,
      minAgeDays = 45,
      now = new Date(),
      limit = 25
    ) {
      const data = await readData();
      const thresholdMs = minAgeDays * 24 * 60 * 60 * 1000;
      const nowMs = now.getTime();

      return data.connections
        .filter((conn) => {
          if (conn.appKey !== appKey) return false;
          if (conn.status !== "connected") return false;
          if (!conn.encryptedRefreshToken) return false;
          if (
            conn.refreshLockedUntil &&
            new Date(conn.refreshLockedUntil).getTime() > nowMs
          ) {
            return false;
          }

          const referenceIso = conn.refreshedAt ?? conn.createdAt;
          const ageMs = nowMs - new Date(referenceIso).getTime();
          return ageMs >= thresholdMs;
        })
        .sort((a, b) => {
          const aTime = new Date(a.refreshedAt ?? a.createdAt).getTime();
          const bTime = new Date(b.refreshedAt ?? b.createdAt).getTime();
          return aTime - bTime;
        })
        .slice(0, limit);
    },

    async claimConnectionForRefresh(
      connectionId,
      lockDurationMs = 5 * 60 * 1000,
      now = new Date()
    ) {
      const data = await readData();
      const target = data.connections.find((c) => c.id === connectionId);
      if (!target || target.status !== "connected") return false;
      const nowMs = now.getTime();
      if (
        target.refreshLockedUntil &&
        new Date(target.refreshLockedUntil).getTime() > nowMs
      ) {
        return false;
      }
      target.refreshLockedUntil = new Date(nowMs + lockDurationMs).toISOString();
      await writeData(data);
      return true;
    },

    async releaseConnectionRefreshLock(connectionId) {
      const data = await readData();
      const target = data.connections.find((c) => c.id === connectionId);
      if (!target) return;
      target.refreshLockedUntil = null;
      await writeData(data);
    },

    async markConnectionNeedsReconnect(connectionId, lastError) {
      const data = await readData();
      const target = data.connections.find((c) => c.id === connectionId);
      if (!target) return;
      target.status = "needs_reconnect";
      target.lastError = lastError ?? "Connection needs to be reauthorized.";
      target.refreshLockedUntil = null;
      target.updatedAt = new Date().toISOString();
      await writeData(data);
    },

    async deleteWorkspaceLinkedInData(workspaceId, appKey = "ads") {
      const data = await readData();
      const matchingIds = new Set(
        data.connections
          .filter((c) => c.workspaceId === workspaceId && c.appKey === appKey)
          .map((c) => c.id)
      );

      const prevConnCount = data.connections.length;
      const prevAccCount = data.adAccounts.length;

      data.connections = data.connections.filter(
        (c) => !matchingIds.has(c.id)
      );
      data.adAccounts = data.adAccounts.filter(
        (a) => !matchingIds.has(a.connectionId)
      );
      data.organizationPages = (data.organizationPages ?? []).filter(
        (p) => !matchingIds.has(p.connectionId)
      );
      if (appKey === "ads") {
        data.audiences = (data.audiences ?? []).filter(
          (aud) => aud.workspaceId !== workspaceId
        );
      }

      await writeData(data);
      return {
        deletedConnections: prevConnCount - data.connections.length,
        deletedAccounts: prevAccCount - data.adAccounts.length,
      };
    },

    async saveAudienceMetadata(input) {
      const data = await readData();
      const audiences = data.audiences ?? [];
      const now = new Date().toISOString();
      const record: LinkedInAudienceMetadataRecord = {
        segmentId: input.segmentId,
        workspaceId: input.workspaceId,
        adAccountId: input.adAccountId,
        audienceType: input.audienceType,
        name: input.name,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
        totalReceived: 0,
        totalValid: 0,
        totalSkippedInvalid: 0,
        totalSucceeded: 0,
        totalFailed: 0,
      };
      const existingIdx = audiences.findIndex(
        (a) =>
          a.workspaceId === input.workspaceId && a.segmentId === input.segmentId
      );
      if (existingIdx >= 0) {
        audiences[existingIdx] = record;
      } else {
        audiences.push(record);
      }
      data.audiences = audiences;
      await writeData(data);
      return record;
    },

    async getAudienceMetadata(workspaceId, segmentId) {
      const data = await readData();
      return (
        (data.audiences ?? []).find(
          (a) => a.workspaceId === workspaceId && a.segmentId === segmentId
        ) ?? null
      );
    },

    async incrementAudienceCounts(workspaceId, segmentId, delta) {
      const data = await readData();
      const audiences = data.audiences ?? [];
      const target = audiences.find(
        (a) => a.workspaceId === workspaceId && a.segmentId === segmentId
      );
      if (!target) return null;
      target.totalReceived += delta.received;
      target.totalValid += delta.valid;
      target.totalSkippedInvalid += delta.skippedInvalid;
      target.totalSucceeded += delta.succeeded;
      target.totalFailed += delta.failed;
      target.updatedAt = new Date().toISOString();
      data.audiences = audiences;
      await writeData(data);
      return target;
    },

    async replaceOrganizationPagesForConnection(
      connectionId,
      workspaceId,
      pages
    ) {
      const data = await readData();
      const now = new Date().toISOString();
      const existing = data.organizationPages ?? [];

      const filtered = existing.filter(
        (p) => p.connectionId !== connectionId
      );

      const nextPages: LinkedInOrganizationPageRecord[] = pages.map((page) => ({
        id: crypto.randomUUID(),
        connectionId,
        workspaceId,
        organizationId: page.organizationId,
        urn: page.urn,
        name: page.name,
        vanityName: page.vanityName ?? null,
        logoUrl: page.logoUrl ?? null,
        role: page.role,
        updatedAt: now,
      }));

      data.organizationPages = [...filtered, ...nextPages];
      await writeData(data);
      return nextPages;
    },

    async getOrganizationPagesByWorkspace(workspaceId) {
      const data = await readData();
      return (data.organizationPages ?? []).filter(
        (p) => p.workspaceId === workspaceId
      );
    },
  };
}

let cachedFileStore: LinkedInStore | null = null;

export function resolveLinkedInStore(): LinkedInStore {
  const mode = process.env.LINKEDIN_STORE?.trim().toLowerCase();
  if (mode === "file") {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "LINKEDIN_STORE=file is not allowed in production. Use MongoDB."
      );
    }
    if (!cachedFileStore) {
      cachedFileStore = createFileLinkedInStore();
    }
    return cachedFileStore;
  }
  return mongoLinkedInStore;
}

export const linkedInStore: LinkedInStore = {
  upsertConnection: (input) => resolveLinkedInStore().upsertConnection(input),
  replaceAdAccountsForConnection: (connectionId, workspaceId, accounts) =>
    resolveLinkedInStore().replaceAdAccountsForConnection(
      connectionId,
      workspaceId,
      accounts
    ),
  getConnectionByWorkspace: (workspaceId, appKey) =>
    resolveLinkedInStore().getConnectionByWorkspace(workspaceId, appKey),
  getAdAccountsByWorkspace: (workspaceId) =>
    resolveLinkedInStore().getAdAccountsByWorkspace(workspaceId),
  findConnectionsEligibleForRefresh: (appKey, minAgeDays, now, limit) =>
    resolveLinkedInStore().findConnectionsEligibleForRefresh(
      appKey,
      minAgeDays,
      now,
      limit
    ),
  claimConnectionForRefresh: (connectionId, lockDurationMs, now) => {
    const store = resolveLinkedInStore();
    return store.claimConnectionForRefresh
      ? store.claimConnectionForRefresh(connectionId, lockDurationMs, now)
      : Promise.resolve(true);
  },
  releaseConnectionRefreshLock: (connectionId) => {
    const store = resolveLinkedInStore();
    return store.releaseConnectionRefreshLock
      ? store.releaseConnectionRefreshLock(connectionId)
      : Promise.resolve();
  },
  markConnectionNeedsReconnect: (connectionId, lastError) =>
    resolveLinkedInStore().markConnectionNeedsReconnect(connectionId, lastError),
  deleteWorkspaceLinkedInData: (workspaceId, appKey) =>
    resolveLinkedInStore().deleteWorkspaceLinkedInData(workspaceId, appKey),
  saveAudienceMetadata: (input) =>
    resolveLinkedInStore().saveAudienceMetadata(input),
  getAudienceMetadata: (workspaceId, segmentId) =>
    resolveLinkedInStore().getAudienceMetadata(workspaceId, segmentId),
  incrementAudienceCounts: (workspaceId, segmentId, delta) =>
    resolveLinkedInStore().incrementAudienceCounts(
      workspaceId,
      segmentId,
      delta
    ),
  replaceOrganizationPagesForConnection: (connectionId, workspaceId, pages) =>
    resolveLinkedInStore().replaceOrganizationPagesForConnection(
      connectionId,
      workspaceId,
      pages
    ),
  getOrganizationPagesByWorkspace: (workspaceId) =>
    resolveLinkedInStore().getOrganizationPagesByWorkspace(workspaceId),
};
