import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const wsA = new ObjectId();
const wsB = new ObjectId();
const userA = new ObjectId();
const fbConnA = new ObjectId();
const igConnA = new ObjectId();
const fbConnB = new ObjectId();
const mediaAssetA = new ObjectId();

const socialConnStore: Array<Record<string, unknown>> = [];
const mediaStore: Array<Record<string, unknown>> = [];
const scheduledStore: Array<Record<string, unknown>> = [];
const publishRecordStore: Array<Record<string, unknown>> = [];

const executeMock = vi.fn();

function matchQuery(
  doc: Record<string, unknown>,
  query: Record<string, unknown>
): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v instanceof ObjectId) {
      return doc[k] instanceof ObjectId && (doc[k] as ObjectId).equals(v);
    }
    if (v && typeof v === "object") {
      const obj = v as Record<string, unknown>;
      if ("$in" in obj) {
        const arr = (obj.$in as unknown[]) || [];
        return arr.some((item) =>
          item instanceof ObjectId && doc[k] instanceof ObjectId
            ? item.equals(doc[k] as ObjectId)
            : item === doc[k]
        );
      }
      if ("$nin" in obj) {
        return !((obj.$nin as unknown[]) || []).includes(doc[k]);
      }
      if ("$ne" in obj) {
        return doc[k] !== obj.$ne;
      }
      if ("$lte" in obj) {
        const d = doc[k] as Date | undefined;
        return Boolean(d && d.getTime() <= (obj.$lte as Date).getTime());
      }
    }
    return doc[k] === v;
  });
}

vi.mock("@/Backend/DB/mongodb", () => ({
  isMongoConfigured: () => true,
}));

vi.mock("@/Backend/Media/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/Backend/Media/storage")>();
  return {
    ...actual,
    getWorkspaceMediaAssets: async (workspaceId: string, assetIds: string[]) => {
      const wsId = new ObjectId(workspaceId);
      return mediaStore.filter(
        (m) =>
          (m.workspaceId as ObjectId).equals(wsId) &&
          assetIds.includes((m._id as ObjectId).toHexString())
      );
    },
  };
});

vi.mock("@/Backend/Publisher/publishOrchestrator", () => ({
  executeMultiPlatformPublish: (...args: unknown[]) => executeMock(...args),
}));

vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    socialConnections: {
      find: (query: Record<string, unknown>) => ({
        toArray: async () => socialConnStore.filter((d) => matchQuery(d, query)),
      }),
    },
    mediaAssets: {
      find: (query: Record<string, unknown>) => ({
        toArray: async () => mediaStore.filter((d) => matchQuery(d, query)),
      }),
    },
    publishRecords: {
      find: (query: Record<string, unknown>) => ({
        sort: () => ({
          toArray: async () =>
            publishRecordStore.filter((d) => matchQuery(d, query)),
        }),
        toArray: async () =>
          publishRecordStore.filter((d) => matchQuery(d, query)),
      }),
    },
    scheduledPosts: {
      insertOne: async (doc: Record<string, unknown>) => {
        const id = new ObjectId();
        const stored = { _id: id, ...doc };
        scheduledStore.push(stored);
        return { insertedId: id };
      },
      findOne: async (query: Record<string, unknown>) =>
        scheduledStore.find((d) => matchQuery(d, query)) || null,
      find: (query: Record<string, unknown>) => ({
        sort: () => ({
          limit: () => ({
            toArray: async () =>
              scheduledStore.filter((d) => matchQuery(d, query)),
          }),
        }),
      }),
      findOneAndUpdate: async (
        filter: Record<string, unknown>,
        update: {
          $set?: Record<string, unknown>;
          $inc?: Record<string, number>;
        }
      ) => {
        const idx = scheduledStore.findIndex((d) => matchQuery(d, filter));
        if (idx < 0) return null;
        if (update.$set) Object.assign(scheduledStore[idx], update.$set);
        if (update.$inc) {
          for (const [k, v] of Object.entries(update.$inc)) {
            scheduledStore[idx][k] =
              ((scheduledStore[idx][k] as number) || 0) + v;
          }
        }
        return scheduledStore[idx];
      },
      updateMany: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown> }
      ) => {
        for (const d of scheduledStore) {
          if (matchQuery(d, filter) && update.$set) {
            Object.assign(d, update.$set);
          }
        }
      },
      deleteOne: async (filter: Record<string, unknown>) => {
        const idx = scheduledStore.findIndex((d) => matchQuery(d, filter));
        if (idx < 0) return { deletedCount: 0 };
        scheduledStore.splice(idx, 1);
        return { deletedCount: 1 };
      },
    },
  }),
}));

import {
  convertLocalDateTimeToUtc,
  createScheduledPost,
  processDueScheduledPosts,
  retryWorkspaceScheduledPost,
  updateWorkspaceScheduledPost,
} from "@/Backend/Publisher/scheduler";

describe("Enterprise Post Scheduling & Auto-Publisher", () => {
  beforeEach(() => {
    socialConnStore.length = 0;
    mediaStore.length = 0;
    scheduledStore.length = 0;
    publishRecordStore.length = 0;
    executeMock.mockReset();

    socialConnStore.push(
      { _id: fbConnA, workspaceId: wsA, platform: "facebook", status: "connected" },
      { _id: igConnA, workspaceId: wsA, platform: "instagram", status: "connected" },
      { _id: fbConnB, workspaceId: wsB, platform: "facebook", status: "connected" }
    );
    mediaStore.push({
      _id: mediaAssetA,
      workspaceId: wsA,
      originalName: "promo.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 120000,
      mediaType: "image",
      createdAt: new Date(),
    });
  });

  it("converts wall-clock local dates across timezones accurately", () => {
    const ist = convertLocalDateTimeToUtc(
      "2026-12-10",
      "14:30",
      "Asia/Kolkata"
    );
    expect(ist.toISOString()).toBe("2026-12-10T09:00:00.000Z");

    const ny = convertLocalDateTimeToUtc(
      "2026-07-01",
      "10:00",
      "America/New_York"
    );
    expect(ny.toISOString()).toBe("2026-07-01T14:00:00.000Z");

    expect(() =>
      convertLocalDateTimeToUtc("2026-12-10", "10:00", "Invalid/Zone")
    ).toThrow(/Unsupported timezone/i);
  });

  it("enforces Meta format rules, future timestamps, and workspace isolation on schedule creation & edit", async () => {
    // Rejects cross-workspace target
    await expect(
      createScheduledPost({
        workspaceId: wsA.toHexString(),
        userId: userA.toHexString(),
        content: "Cross tenant",
        selectedConnectionIds: [fbConnB.toHexString()],
        mediaAssetIds: [],
        localDate: "2027-05-01",
        localTime: "12:00",
        timezone: "UTC",
      })
    ).rejects.toThrow(/Unauthorized/i);

    // Rejects Instagram text-only schedule
    await expect(
      createScheduledPost({
        workspaceId: wsA.toHexString(),
        userId: userA.toHexString(),
        content: "IG needs media",
        selectedConnectionIds: [igConnA.toHexString()],
        mediaAssetIds: [],
        localDate: "2027-05-01",
        localTime: "12:00",
        timezone: "UTC",
      })
    ).rejects.toThrow(/does not support text-only/i);

    const created = await createScheduledPost({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      content: "Scheduled Campaign",
      selectedConnectionIds: [fbConnA.toHexString(), igConnA.toHexString()],
      mediaAssetIds: [mediaAssetA.toHexString()],
      localDate: "2027-05-01",
      localTime: "12:00",
      timezone: "Asia/Dubai",
    });

    expect(created.status).toBe("scheduled");
    expect(created.timezone).toBe("Asia/Dubai");

    // Edit & reschedule cleanly
    const rescheduled = await updateWorkspaceScheduledPost({
      workspaceId: wsA.toHexString(),
      scheduleId: created.id,
      action: "edit",
      content: "Updated Campaign",
      localDate: "2027-05-02",
      localTime: "15:00",
      timezone: "UTC",
    });
    expect(rescheduled.content).toBe("Updated Campaign");
    expect(rescheduled.localDate).toBe("2027-05-02");
  });

  it("prevents duplicate auto-publishing across concurrent worker ticks and retries only failed accounts", async () => {
    const batchId = new ObjectId();
    const jobId = new ObjectId();
    scheduledStore.push({
      _id: jobId,
      workspaceId: wsA,
      userId: userA,
      title: "Due Campaign",
      content: "Launching now",
      selectedConnectionIds: [fbConnA.toHexString(), igConnA.toHexString()],
      mediaItems: [{ assetId: mediaAssetA.toHexString(), order: 0 }],
      scheduledForUtc: new Date(Date.now() - 10_000),
      timezone: "UTC",
      localDate: "2026-12-08",
      localTime: "10:00",
      status: "scheduled",
      publishBatchId: null,
      lastError: null,
      attemptCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      publishedAt: null,
    });

    executeMock.mockResolvedValue({
      batch: {
        id: batchId.toHexString(),
        status: "partial",
        records: [
          {
            id: new ObjectId().toHexString(),
            connectionId: fbConnA.toHexString(),
            accountName: "FB Page",
            status: "published",
          },
          {
            id: new ObjectId().toHexString(),
            connectionId: igConnA.toHexString(),
            accountName: "IG Account",
            status: "failed",
            errorMessage: "Temporary rate limit",
          },
        ],
      },
      deduplicated: false,
    });

    // Simulate two concurrent ticks firing at once
    await Promise.all([
      processDueScheduledPosts({ workspaceId: wsA.toHexString() }),
      processDueScheduledPosts({ workspaceId: wsA.toHexString() }),
    ]);

    expect(executeMock).toHaveBeenCalledTimes(1);
    expect(scheduledStore[0].status).toBe("partial");

    // Seed previous publish records so retry targets ONLY igConnA
    publishRecordStore.push(
      {
        _id: new ObjectId(),
        batchId,
        workspaceId: wsA,
        connectionId: fbConnA,
        platform: "facebook",
        externalAccountId: "fb_1",
        accountName: "FB Page",
        content: "Launching now",
        mediaRefs: [],
        status: "published",
        createdAt: new Date(),
      },
      {
        _id: new ObjectId(),
        batchId,
        workspaceId: wsA,
        connectionId: igConnA,
        platform: "instagram",
        externalAccountId: "ig_1",
        accountName: "IG Account",
        content: "Launching now",
        mediaRefs: [],
        status: "failed",
        errorMessage: "Temporary rate limit",
        createdAt: new Date(),
      }
    );

    const retryBatchId = new ObjectId();
    executeMock.mockResolvedValueOnce({
      batch: {
        id: retryBatchId.toHexString(),
        status: "succeeded",
        records: [
          {
            id: new ObjectId().toHexString(),
            connectionId: igConnA.toHexString(),
            accountName: "IG Account",
            status: "published",
          },
        ],
      },
      deduplicated: false,
    });

    const retried = await retryWorkspaceScheduledPost({
      workspaceId: wsA.toHexString(),
      scheduleId: jobId.toHexString(),
    });

    expect(executeMock).toHaveBeenCalledTimes(2);
    expect(
      (executeMock.mock.calls[1][0] as { selectedConnectionIds: string[] })
        .selectedConnectionIds
    ).toEqual([igConnA.toHexString()]);
    expect(retried.status).toBe("published");
  });
});

