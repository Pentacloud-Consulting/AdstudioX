import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { LinkedInAppKey } from "./config";

/**
 * WARNING: Local-dev JSON file store (.data/linkedin-store.json).
 * This store will NOT persist on Vercel serverless (ephemeral/read-only filesystem)
 * and MUST be replaced with the team's real database implementation before production.
 */

export type LinkedInConnectionStatus = "connected" | "needs_reconnect";
export type LinkedInAudienceType = "contact_list" | "company_list";

export interface LinkedInAudienceMetadataRecord {
  segmentId: string;
  clientId: string;
  adAccountId: string;
  audienceType: LinkedInAudienceType;
  name: string;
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
  clientId: string;
  adAccountId: string;
  audienceType: LinkedInAudienceType;
  name: string;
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
  clientId: string;
  appKey: LinkedInAppKey;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  createdAt: string;
  updatedAt: string;
  refreshedAt: string | null;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string | null;
  grantedScopes: string[];
  status: LinkedInConnectionStatus;
  personUrn?: string | null;
}

export interface LinkedInAdAccountRecord {
  id: string;
  connectionId: string;
  clientId: string;
  accountId: string;
  urn: string;
  name: string;
  status: string;
  currency: string;
  updatedAt: string;
}

export interface UpsertLinkedInConnectionInput {
  clientId: string;
  appKey: LinkedInAppKey;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string | null;
  grantedScopes: string[];
  status?: LinkedInConnectionStatus;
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
  clientId: string;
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
    clientId: string,
    accounts: SaveAdAccountInput[]
  ): Promise<LinkedInAdAccountRecord[]>;
  getConnectionByClient(
    clientId: string,
    appKey?: LinkedInAppKey
  ): Promise<LinkedInConnectionRecord | null>;
  getAdAccountsByClient(clientId: string): Promise<LinkedInAdAccountRecord[]>;
  findConnectionsEligibleForRefresh(
    appKey: LinkedInAppKey,
    minAgeDays?: number,
    now?: Date
  ): Promise<LinkedInConnectionRecord[]>;
  markConnectionNeedsReconnect(connectionId: string): Promise<void>;
  deleteClientLinkedInData(
    clientId: string,
    appKey?: LinkedInAppKey
  ): Promise<{ deletedConnections: number; deletedAccounts: number }>;
  saveAudienceMetadata(
    input: SaveAudienceMetadataInput
  ): Promise<LinkedInAudienceMetadataRecord>;
  getAudienceMetadata(
    clientId: string,
    segmentId: string
  ): Promise<LinkedInAudienceMetadataRecord | null>;
  incrementAudienceCounts(
    clientId: string,
    segmentId: string,
    delta: IncrementAudienceCountsInput
  ): Promise<LinkedInAudienceMetadataRecord | null>;
  replaceOrganizationPagesForConnection(
    connectionId: string,
    clientId: string,
    pages: SaveOrganizationPageInput[]
  ): Promise<LinkedInOrganizationPageRecord[]>;
  getOrganizationPagesByClient(
    clientId: string
  ): Promise<LinkedInOrganizationPageRecord[]>;
}

interface StoreFileData {
  connections: LinkedInConnectionRecord[];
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
        (c) => c.clientId === input.clientId && c.appKey === input.appKey
      );

      if (idx >= 0) {
        const existing = data.connections[idx];
        const updated: LinkedInConnectionRecord = {
          ...existing,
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
        clientId: input.clientId,
        appKey: input.appKey,
        encryptedAccessToken: input.encryptedAccessToken,
        encryptedRefreshToken: input.encryptedRefreshToken,
        createdAt: now,
        updatedAt: now,
        refreshedAt: input.refreshedAt ?? null,
        accessTokenExpiresAt: input.accessTokenExpiresAt,
        refreshTokenExpiresAt: input.refreshTokenExpiresAt,
        grantedScopes: input.grantedScopes,
        status: input.status ?? "connected",
        personUrn: input.personUrn ?? null,
      };
      data.connections.push(created);
      await writeData(data);
      return created;
    },

    async replaceAdAccountsForConnection(connectionId, clientId, accounts) {
      const data = await readData();
      const now = new Date().toISOString();

      data.adAccounts = data.adAccounts.filter(
        (a) => a.connectionId !== connectionId
      );

      const nextAccounts: LinkedInAdAccountRecord[] = accounts.map((acc) => ({
        id: crypto.randomUUID(),
        connectionId,
        clientId,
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

    async getConnectionByClient(clientId, appKey = "ads") {
      const data = await readData();
      return (
        data.connections.find(
          (c) => c.clientId === clientId && c.appKey === appKey
        ) ?? null
      );
    },

    async getAdAccountsByClient(clientId) {
      const data = await readData();
      return data.adAccounts.filter((a) => a.clientId === clientId);
    },

    async findConnectionsEligibleForRefresh(
      appKey,
      minAgeDays = 45,
      now = new Date()
    ) {
      const data = await readData();
      const thresholdMs = minAgeDays * 24 * 60 * 60 * 1000;
      const nowMs = now.getTime();

      return data.connections.filter((conn) => {
        if (conn.appKey !== appKey) return false;
        if (conn.status !== "connected") return false;
        if (!conn.encryptedRefreshToken) return false;

        const referenceIso = conn.refreshedAt ?? conn.createdAt;
        const ageMs = nowMs - new Date(referenceIso).getTime();
        return ageMs >= thresholdMs;
      });
    },

    async markConnectionNeedsReconnect(connectionId) {
      const data = await readData();
      const target = data.connections.find((c) => c.id === connectionId);
      if (!target) return;
      target.status = "needs_reconnect";
      target.updatedAt = new Date().toISOString();
      await writeData(data);
    },

    async deleteClientLinkedInData(clientId, appKey = "ads") {
      const data = await readData();
      const matchingIds = new Set(
        data.connections
          .filter((c) => c.clientId === clientId && c.appKey === appKey)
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
          (aud) => aud.clientId !== clientId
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
        clientId: input.clientId,
        adAccountId: input.adAccountId,
        audienceType: input.audienceType,
        name: input.name,
        createdAt: now,
        updatedAt: now,
        totalReceived: 0,
        totalValid: 0,
        totalSkippedInvalid: 0,
        totalSucceeded: 0,
        totalFailed: 0,
      };
      const existingIdx = audiences.findIndex(
        (a) => a.clientId === input.clientId && a.segmentId === input.segmentId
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

    async getAudienceMetadata(clientId, segmentId) {
      const data = await readData();
      return (
        (data.audiences ?? []).find(
          (a) => a.clientId === clientId && a.segmentId === segmentId
        ) ?? null
      );
    },

    async incrementAudienceCounts(clientId, segmentId, delta) {
      const data = await readData();
      const audiences = data.audiences ?? [];
      const target = audiences.find(
        (a) => a.clientId === clientId && a.segmentId === segmentId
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

    async replaceOrganizationPagesForConnection(connectionId, clientId, pages) {
      const data = await readData();
      const now = new Date().toISOString();
      const existing = data.organizationPages ?? [];

      const filtered = existing.filter(
        (p) => p.connectionId !== connectionId
      );

      const nextPages: LinkedInOrganizationPageRecord[] = pages.map((page) => ({
        id: crypto.randomUUID(),
        connectionId,
        clientId,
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

    async getOrganizationPagesByClient(clientId) {
      const data = await readData();
      return (data.organizationPages ?? []).filter(
        (p) => p.clientId === clientId
      );
    },
  };
}

export const linkedInStore: LinkedInStore = createFileLinkedInStore();
