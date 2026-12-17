import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StorageError } from "@/Backend/Storage/core/storage.types";

const storageWrites: Array<{
  workspaceId: string;
  kind: string;
  payload: Record<string, unknown>;
  meta: Record<string, unknown>;
}> = [];
let forceStorageFailure: Error | null = null;
let signedInStorageOrg: string | null = null;

vi.mock("@/Backend/Storage/shared/auth.middleware", () => ({
  getAuthenticatedStorageOrg: async () =>
    signedInStorageOrg
      ? { orgId: signedInStorageOrg, email: "a@example.com", name: "A" }
      : null,
}));

const throttleDocs: Array<{
  snapshotKey: string;
  expiresAt: Date;
  createdAt: Date;
}> = [];

vi.mock("@/Backend/DB/mongodb", () => {
  const getTestDb = async () => ({
    databaseName: "test_db",
    collection: () => ({
      createIndex: async () => "ok",
      findOneAndUpdate: async (
        filter: { snapshotKey: string; expiresAt?: { $lte?: Date } },
        update: { $set: { expiresAt: Date } }
      ) => {
        const doc = throttleDocs.find(
          (d) =>
            d.snapshotKey === filter.snapshotKey &&
            (!filter.expiresAt?.$lte ||
              d.expiresAt.getTime() <= filter.expiresAt.$lte.getTime())
        );
        if (!doc) return null;
        const prev = { ...doc };
        doc.expiresAt = update.$set.expiresAt;
        return prev;
      },
      insertOne: async (doc: {
        snapshotKey: string;
        expiresAt: Date;
        createdAt: Date;
      }) => {
        if (throttleDocs.some((d) => d.snapshotKey === doc.snapshotKey)) {
          const dupErr = new Error("E11000 duplicate key") as Error & {
            code?: number;
          };
          dupErr.code = 11000;
          throw dupErr;
        }
        throttleDocs.push({ ...doc });
        return { insertedId: new ObjectId() };
      },
    }),
  });
  return {
    isMongoConfigured: () => true,
    isPlatformMongoConfigured: () => true,
    getDb: getTestDb,
    getPlatformDb: getTestDb,
  };
});

vi.mock("@/Backend/Storage/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/Backend/Storage/core")>();
  return {
    ...actual,
    storageRouter: {
      write: async (
        workspaceId: string,
        kind: string,
        payload: Record<string, unknown>,
        meta: Record<string, unknown>
      ) => {
        if (forceStorageFailure) {
          throw forceStorageFailure;
        }
        storageWrites.push({ workspaceId, kind, payload, meta });
        return {
          ok: true,
          provider: "s3",
          kind,
          id: String(meta.id ?? "test-id"),
          attempts: 1,
          latencyMs: 5,
        };
      },
    },
  };
});

import {
  persistLinkedInAdsReportToClientStorage,
  persistLinkedInEngagementCountsToClientStorage,
  persistLinkedInPageAnalyticsToClientStorage,
  persistLinkedInPostAnalyticsToClientStorage,
  persistLinkedInPostToClientStorage,
} from "@/Backend/lib/linkedin/client-storage";

describe("LinkedIn Phase 2 client-storage persistence", () => {
  const wsA = new ObjectId().toHexString();
  const wsB = new ObjectId().toHexString();

  beforeEach(() => {
    storageWrites.length = 0;
    throttleDocs.length = 0;
    forceStorageFailure = null;
    signedInStorageOrg = null;
  });

  it("writes to the storage connection saved by the storage screens (the signed-in storage org)", async () => {
    signedInStorageOrg = "acme-co";
    const res = await persistLinkedInPostToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      postUrn: "urn:li:share:777",
      organizationId: "999",
      commentary: "hello",
      asDraft: true,
    });
    expect(res.ok).toBe(true);
    expect(storageWrites).toHaveLength(1);
    expect(storageWrites[0].workspaceId).toBe("acme-co");
  });

  it("writes posts, analytics snapshots, and engagement counts to the exact workspace storage", async () => {
    const postRes = await persistLinkedInPostToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      postUrn: "urn:li:share:12345",
      organizationId: "999",
      commentary: "Hello from Workspace A",
      asDraft: false,
      mediaType: "article",
      mediaRefs: ["https://example.com/article"],
      status: "published",
    });

    const pageAnalyticsRes = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      organizationId: "999",
      days: 30,
      totals: { impressions: 1000, clicks: 40 },
      daily: [{ date: "2026-12-01", impressions: 1000, clicks: 40 }],
    });

    const postAnalyticsRes = await persistLinkedInPostAnalyticsToClientStorage({
      workspaceId: wsB,
      userId: "user-b",
      organizationId: "888",
      postUrn: "urn:li:share:99999",
      metrics: { impressions: 250, clicks: 12 },
    });

    const adsReportRes = await persistLinkedInAdsReportToClientStorage({
      workspaceId: wsB,
      userId: "user-b",
      adAccountId: "555",
      days: 7,
      metrics: { impressions: 500, clicks: 20, spend: 42.5, currency: "USD" },
    });

    const countsRes = await persistLinkedInEngagementCountsToClientStorage({
      workspaceId: wsA,
      organizationId: "999",
      postUrn: "urn:li:share:12345",
      likeCount: 18,
      commentCount: 3,
    });

    expect(postRes.ok).toBe(true);
    expect(pageAnalyticsRes.ok).toBe(true);
    expect(postAnalyticsRes.ok).toBe(true);
    expect(adsReportRes.ok).toBe(true);
    expect(countsRes.ok).toBe(true);

    const wsAWrites = storageWrites.filter((w) => w.workspaceId === wsA);
    const wsBWrites = storageWrites.filter((w) => w.workspaceId === wsB);

    expect(wsAWrites.map((w) => w.kind)).toEqual(["draft", "report", "sentiment"]);
    expect(wsBWrites.map((w) => w.kind)).toEqual(["report", "report"]);

    // Never store tokens, emails, hashes, company lists, or raw comments
    const serialized = JSON.stringify(storageWrites);
    expect(serialized).not.toMatch(/encryptedAccessToken|refreshToken|@|rawComment|commenterName/i);
    expect(wsAWrites[2].payload).toEqual(
      expect.objectContaining({
        platform: "linkedin",
        recordType: "post_engagement_counts",
        likeCount: 18,
        commentCount: 3,
      })
    );
  });

  it("throttles identical analytics snapshots to at most once per hour across instances", async () => {
    const first = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      organizationId: "999",
      days: 30,
      totals: { impressions: 1000 },
    });
    const second = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      organizationId: "999",
      days: 30,
      totals: { impressions: 1005 },
    });
    const differentRange = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      organizationId: "999",
      days: 7,
      totals: { impressions: 300 },
    });
    const differentWorkspace = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsB,
      userId: "user-b",
      organizationId: "999",
      days: 30,
      totals: { impressions: 200 },
    });

    expect(first.ok).toBe(true);
    expect(first.throttled).toBeUndefined();
    expect(second.ok).toBe(true);
    expect(second.skipped).toBe(true);
    expect(second.throttled).toBe(true);
    expect(differentRange.throttled).toBeUndefined();
    expect(differentWorkspace.throttled).toBeUndefined();
    expect(storageWrites).toHaveLength(3);

    // Expire the first snapshot's TTL and confirm it writes again
    throttleDocs[0].expiresAt = new Date(Date.now() - 1000);
    const afterExpiry = await persistLinkedInPageAnalyticsToClientStorage({
      workspaceId: wsA,
      userId: "user-a",
      organizationId: "999",
      days: 30,
      totals: { impressions: 1100 },
    });
    expect(afterExpiry.throttled).toBeUndefined();
    expect(storageWrites).toHaveLength(4);
  });

  it("never throws when no storage connector is configured (NO_CONNECTOR) or storage fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      forceStorageFailure = new StorageError({
        code: "NO_CONNECTOR",
        message: "No active storage connector found.",
      });

      const res = await persistLinkedInPostToClientStorage({
        workspaceId: wsA,
        userId: "user-a",
        postUrn: "urn:li:share:777",
        organizationId: "999",
        commentary: "Best-effort test post",
        asDraft: false,
      });

      expect(res.ok).toBe(false);
      expect(res.skipped).toBe(true);
      expect(res.errorCode).toBe("NO_CONNECTOR");

      // Log must only contain workspaceId, kind, errorCode — no commentary/tokens
      const logged = warnSpy.mock.calls.map((c) => String(c[0])).join("\n");
      expect(logged).toContain("NO_CONNECTOR");
      expect(logged).not.toContain("Best-effort test post");
    } finally {
      warnSpy.mockRestore();
    }
  });
});
