import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/Backend/Auth/workspaceSession";
import { encryptSecret } from "@/Backend/Security/crypto";
import { resolveLinkedInAppConfig } from "@/Backend/lib/linkedin/config";
import { assertCan, getLinkedInPermissions } from "@/Backend/lib/linkedin/policy";
import { runLinkedInTokenRefresh } from "@/Backend/lib/linkedin/refresh";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import { createFileLinkedInStore } from "@/Backend/lib/linkedin/store";

// In-memory mock of LinkedIn MongoDB collections for enterprise isolation, state, and usage tests
const mockConnections: Array<Record<string, unknown>> = [];
const mockAdAccounts: Array<Record<string, unknown>> = [];
const mockPages: Array<Record<string, unknown>> = [];
const mockAudiences: Array<Record<string, unknown>> = [];
const mockStates: Array<Record<string, unknown>> = [];
const mockUsage: Array<Record<string, unknown>> = [];
const mockAuditLogs: Array<Record<string, unknown>> = [];

function matches(doc: Record<string, unknown>, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v instanceof ObjectId) {
      return doc[k] instanceof ObjectId && (doc[k] as ObjectId).equals(v);
    }
    if (v && typeof v === "object" && "$ne" in (v as Record<string, unknown>)) {
      return doc[k] !== (v as { $ne: unknown }).$ne;
    }
    return doc[k] === v;
  });
}

vi.mock("@/Backend/DB/linkedinModels", () => ({
  getLinkedInCollections: async () => ({
    linkedinConnections: {
      findOne: async (q: Record<string, unknown>) =>
        mockConnections.find((d) => matches(d, q)) ?? null,
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> },
        opts?: { upsert?: boolean }
      ) => {
        const idx = mockConnections.findIndex((d) => matches(d, filter));
        if (idx >= 0) {
          Object.assign(mockConnections[idx], update.$set ?? {});
          return mockConnections[idx];
        }
        if (opts?.upsert) {
          const doc = {
            _id: new ObjectId(),
            ...(update.$setOnInsert ?? {}),
            ...(update.$set ?? {}),
          };
          mockConnections.push(doc);
          return doc;
        }
        return null;
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        let deletedCount = 0;
        for (let i = mockConnections.length - 1; i >= 0; i--) {
          if (matches(mockConnections[i], filter)) {
            mockConnections.splice(i, 1);
            deletedCount++;
          }
        }
        return { deletedCount };
      },
    },
    linkedinAdAccounts: {
      find: (q: Record<string, unknown>) => ({
        sort: () => ({
          toArray: async () => mockAdAccounts.filter((d) => matches(d, q)),
        }),
      }),
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> }
      ) => {
        const idx = mockAdAccounts.findIndex((d) => matches(d, filter));
        if (idx >= 0) {
          Object.assign(mockAdAccounts[idx], update.$set ?? {});
          return mockAdAccounts[idx];
        }
        const doc = {
          _id: new ObjectId(),
          ...(update.$setOnInsert ?? {}),
          ...(update.$set ?? {}),
        };
        mockAdAccounts.push(doc);
        return doc;
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        let deletedCount = 0;
        for (let i = mockAdAccounts.length - 1; i >= 0; i--) {
          if (matches(mockAdAccounts[i], filter)) {
            mockAdAccounts.splice(i, 1);
            deletedCount++;
          }
        }
        return { deletedCount };
      },
    },
    linkedinPages: {
      find: (q: Record<string, unknown>) => ({
        sort: () => ({
          toArray: async () => mockPages.filter((d) => matches(d, q)),
        }),
      }),
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> }
      ) => {
        const idx = mockPages.findIndex((d) => matches(d, filter));
        if (idx >= 0) {
          Object.assign(mockPages[idx], update.$set ?? {});
          return mockPages[idx];
        }
        const doc = {
          _id: new ObjectId(),
          ...(update.$setOnInsert ?? {}),
          ...(update.$set ?? {}),
        };
        mockPages.push(doc);
        return doc;
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        let deletedCount = 0;
        for (let i = mockPages.length - 1; i >= 0; i--) {
          if (matches(mockPages[i], filter)) {
            mockPages.splice(i, 1);
            deletedCount++;
          }
        }
        return { deletedCount };
      },
    },
    linkedinAudiences: {
      findOne: async (q: Record<string, unknown>) =>
        mockAudiences.find((d) => matches(d, q)) ?? null,
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> }
      ) => {
        const idx = mockAudiences.findIndex((d) => matches(d, filter));
        if (idx >= 0) {
          Object.assign(mockAudiences[idx], update.$set ?? {});
          return mockAudiences[idx];
        }
        const doc = {
          _id: new ObjectId(),
          ...(update.$setOnInsert ?? {}),
          ...(update.$set ?? {}),
        };
        mockAudiences.push(doc);
        return doc;
      },
    },
    linkedinOAuthStates: {
      insertOne: async (doc: Record<string, unknown>) => {
        mockStates.push({ _id: new ObjectId(), ...doc });
        return { insertedId: doc._id };
      },
      findOneAndDelete: async (filter: Record<string, unknown>) => {
        const idx = mockStates.findIndex((d) => matches(d, filter));
        if (idx < 0) return null;
        return mockStates.splice(idx, 1)[0];
      },
    },
    linkedinApiUsage: {
      findOne: async (q: Record<string, unknown>) =>
        mockUsage.find((d) => matches(d, q)) ?? null,
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: { $inc?: { count?: number }; $set?: Record<string, unknown> }
      ) => {
        const idx = mockUsage.findIndex((d) => matches(d, filter));
        if (idx >= 0) {
          mockUsage[idx].count =
            Number(mockUsage[idx].count ?? 0) + Number(update.$inc?.count ?? 0);
          Object.assign(mockUsage[idx], update.$set ?? {});
          return mockUsage[idx];
        }
        const doc = {
          _id: new ObjectId(),
          ...filter,
          count: Number(update.$inc?.count ?? 0),
          ...(update.$set ?? {}),
        };
        mockUsage.push(doc);
        return doc;
      },
    },
    linkedinAuditLogs: {
      insertOne: async (doc: Record<string, unknown>) => {
        mockAuditLogs.push({ _id: new ObjectId(), ...doc });
        return { insertedId: doc._id };
      },
    },
  }),
}));

import {
  consumeLinkedInOAuthState,
  createLinkedInOAuthState,
} from "@/Backend/lib/linkedin/auth";
import { mongoLinkedInStore } from "@/Backend/lib/linkedin/mongo-store";
import {
  getPersistedUsageSnapshot,
  recordPersistedUsageCall,
} from "@/Backend/lib/linkedin/usage";

describe("LinkedIn enterprise architecture", () => {
  const wsA = new ObjectId().toHexString();
  const wsB = new ObjectId().toHexString();

  beforeEach(() => {
    mockConnections.length = 0;
    mockAdAccounts.length = 0;
    mockPages.length = 0;
    mockAudiences.length = 0;
    mockStates.length = 0;
    mockUsage.length = 0;
    mockAuditLogs.length = 0;
  });

  it("enforces strict workspace isolation across connections, ad accounts, and audiences", async () => {
    const connA = await mongoLinkedInStore.upsertConnection({
      workspaceId: wsA,
      appKey: "ads",
      connectedByUserId: "user-a",
      encryptedAccessToken: encryptSecret("secret-token-a"),
      encryptedRefreshToken: null,
      accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      refreshTokenExpiresAt: null,
      grantedScopes: ["r_ads"],
    });
    await mongoLinkedInStore.replaceAdAccountsForConnection(connA.id, wsA, [
      {
        accountId: "123",
        urn: "urn:li:sponsoredAccount:123",
        name: "Workspace A Ads",
        status: "ACTIVE",
        currency: "USD",
      },
    ]);
    await mongoLinkedInStore.saveAudienceMetadata({
      segmentId: "seg-a",
      workspaceId: wsA,
      adAccountId: "urn:li:sponsoredAccount:123",
      audienceType: "contact_list",
      name: "A Audience",
    });

    expect(await mongoLinkedInStore.getConnectionByWorkspace(wsA, "ads")).not.toBeNull();
    expect(await mongoLinkedInStore.getConnectionByWorkspace(wsB, "ads")).toBeNull();
    expect(await mongoLinkedInStore.getAdAccountsByWorkspace(wsB)).toEqual([]);
    expect(await mongoLinkedInStore.getAudienceMetadata(wsB, "seg-a")).toBeNull();
  });

  it("enforces role policy table for owner, admin, and editor", () => {
    expect(() => assertCan({ role: "owner" }, "connect")).not.toThrow();
    expect(() => assertCan({ role: "admin" }, "manage_audiences")).not.toThrow();
    expect(() => assertCan({ role: "editor" }, "publish")).not.toThrow();
    expect(() => assertCan({ role: "editor" }, "comment")).not.toThrow();
    expect(() => assertCan({ role: "editor" }, "view_analytics")).not.toThrow();

    expect(() => assertCan({ role: "editor" }, "connect")).toThrow(ForbiddenError);
    expect(() => assertCan({ role: "editor" }, "disconnect")).toThrow(ForbiddenError);
    expect(() => assertCan({ role: "editor" }, "manage_audiences")).toThrow(
      ForbiddenError
    );

    const editorPerms = getLinkedInPermissions("editor");
    expect(editorPerms).toEqual({
      canConnect: false,
      canDisconnect: false,
      canPublish: true,
      canComment: true,
      canViewAnalytics: true,
      canManageAudiences: false,
    });
  });

  it("binds OAuth state to workspace, user, and appKey and consumes it once", async () => {
    const rawState = await createLinkedInOAuthState({
      workspaceId: wsA,
      userId: "user-a",
      appKey: "ads",
      redirectUri: "https://app.example.com/v1/auth/linkedin/callback",
    });

    // Wrong workspace or wrong user cannot consume
    expect(
      await consumeLinkedInOAuthState({
        rawState,
        workspaceId: wsB,
        userId: "user-a",
        appKey: "ads",
      })
    ).toBeNull();

    // Correct workspace & user consumes once
    const consumed = await consumeLinkedInOAuthState({
      rawState,
      workspaceId: wsA,
      userId: "user-a",
      appKey: "ads",
    });
    expect(consumed?.redirectUri).toBe(
      "https://app.example.com/v1/auth/linkedin/callback"
    );

    // Replay fails
    expect(
      await consumeLinkedInOAuthState({
        rawState,
        workspaceId: wsA,
        userId: "user-a",
        appKey: "ads",
      })
    ).toBeNull();
  });

  it("resolves LinkedIn credentials and redirect URIs from APP_PUBLIC_URL without localhost in production", () => {
    const prevEnv = { ...process.env };
    try {
      process.env.LINKEDIN_ADS_CLIENT_ID = "ads-client-id";
      process.env.LINKEDIN_ADS_CLIENT_SECRET = "ads-client-secret";
      delete process.env.LINKEDIN_ADS_REDIRECT_URI;
      process.env.APP_PUBLIC_URL = "https://studio.example.com/";

      const cfg = resolveLinkedInAppConfig("ads");
      expect(cfg.redirectUri).toBe(
        "https://studio.example.com/v1/auth/linkedin/callback"
      );

      // Override takes precedence
      process.env.LINKEDIN_ADS_REDIRECT_URI = "https://override.example.com/cb";
      expect(resolveLinkedInAppConfig("ads").redirectUri).toBe(
        "https://override.example.com/cb"
      );
    } finally {
      process.env = prevEnv;
    }
  });

  it("refreshes across workspaces/appKeys with atomic double-run lock", async () => {
    const prevEnv = { ...process.env };
    const prevFetch = globalThis.fetch;
    const tmpPath = path.join(os.tmpdir(), `test-refresh-${Date.now()}.json`);
    try {
      process.env.LINKEDIN_ADS_CLIENT_ID = "ads-id";
      process.env.LINKEDIN_ADS_CLIENT_SECRET = "ads-secret";
      process.env.LINKEDIN_COMMUNITY_CLIENT_ID = "comm-id";
      process.env.LINKEDIN_COMMUNITY_CLIENT_SECRET = "comm-secret";
      process.env.APP_PUBLIC_URL = "https://studio.example.com";

      const tmpStore = createFileLinkedInStore(tmpPath);
      const oldIso = new Date(Date.now() - 50 * 86400_000).toISOString();

      const c1 = await tmpStore.upsertConnection({
        workspaceId: wsA,
        appKey: "ads",
        encryptedAccessToken: encryptSecret("old-access-1"),
        encryptedRefreshToken: encryptSecret("old-refresh-1"),
        accessTokenExpiresAt: oldIso,
        refreshTokenExpiresAt: null,
        grantedScopes: ["r_ads"],
        refreshedAt: oldIso,
      });
      await tmpStore.upsertConnection({
        workspaceId: wsB,
        appKey: "community",
        encryptedAccessToken: encryptSecret("old-access-2"),
        encryptedRefreshToken: encryptSecret("old-refresh-2"),
        accessTokenExpiresAt: oldIso,
        refreshTokenExpiresAt: null,
        grantedScopes: ["rw_organization_admin"],
        refreshedAt: oldIso,
      });

      // Pre-lock c1 to simulate concurrent server instance; second claim must fail
      expect(await tmpStore.claimConnectionForRefresh!(c1.id, 60_000, new Date())).toBe(true);
      expect(await tmpStore.claimConnectionForRefresh!(c1.id, 60_000, new Date())).toBe(false);

      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            access_token: "fresh-access",
            expires_in: 5184000,
            refresh_token: "fresh-refresh",
            refresh_token_expires_in: 31536000,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      const summary = await runLinkedInTokenRefresh(tmpStore);
      // Only c2 is refreshed; locked c1 is untouched
      expect(summary.refreshed).toBe(1);
      expect(summary.failed).toBe(0);
    } finally {
      process.env = prevEnv;
      globalThis.fetch = prevFetch;
      await fs.rm(tmpPath, { force: true }).catch(() => {});
    }
  });

  it("persists atomic app-wide and per-workspace usage counters with 80%/95% thresholds", async () => {
    for (let i = 0; i < 80; i++) {
      await recordPersistedUsageCall(wsA, "community");
    }
    const snapA = await getPersistedUsageSnapshot(wsA, "community");
    expect(snapA.appCallsToday).toBe(80);
    expect(snapA.memberCallsToday).toBe(80);
    expect(snapA.warning).toBe(true);
    expect(snapA.nonEssentialBlocked).toBe(false);

    for (let i = 0; i < 15; i++) {
      await recordPersistedUsageCall(wsA, "community");
    }
    const blockedA = await getPersistedUsageSnapshot(wsA, "community");
    expect(blockedA.memberCallsToday).toBe(95);
    expect(blockedA.nonEssentialBlocked).toBe(true);

    // Workspace B still has its own per-workspace count = 0
    const snapB = await getPersistedUsageSnapshot(wsB, "community");
    expect(snapB.memberCallsToday).toBe(0);
  });

  it("maps ForbiddenError to 403 without leaking secrets or personal data", async () => {
    const res = linkedInRouteError(
      new ForbiddenError("You do not have permission.")
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe("forbidden");
    expect(body.error).not.toMatch(/token|secret|@/i);
  });
});
