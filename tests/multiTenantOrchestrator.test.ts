import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/Backend/Security/crypto";

const wsA = new ObjectId();
const wsB = new ObjectId();
const userA = new ObjectId();

const fbConnA = {
  _id: new ObjectId(),
  workspaceId: wsA,
  connectedByUserId: userA,
  platform: "facebook" as const,
  authMethod: "facebook_login" as const,
  externalAccountId: "fb_page_a",
  accountName: "Client A Facebook",
  encryptedUserToken: encryptSecret("tok_u"),
  encryptedAccessToken: encryptSecret("tok_fb_a"),
  grantedScopes: ["pages_manage_posts"],
  status: "connected" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const igConnA = {
  _id: new ObjectId(),
  workspaceId: wsA,
  connectedByUserId: userA,
  platform: "instagram" as const,
  authMethod: "facebook_login" as const,
  externalAccountId: "ig_acct_a",
  accountName: "Client A Instagram",
  encryptedUserToken: encryptSecret("tok_u"),
  encryptedAccessToken: encryptSecret("tok_ig_a"),
  grantedScopes: ["instagram_content_publish"],
  status: "connected" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const fbConnB = {
  ...fbConnA,
  _id: new ObjectId(),
  workspaceId: wsB,
  externalAccountId: "fb_page_b",
  accountName: "Client B Secret Page",
};

// In-memory mock store for publishBatches & publishRecords
const batchesStore: Array<Record<string, unknown>> = [];
const recordsStore: Array<Record<string, unknown>> = [];
const connUpdates: Array<Record<string, unknown>> = [];

vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    socialConnections: {
      find: (query: { _id?: { $in: ObjectId[] }; workspaceId?: ObjectId }) => ({
        toArray: async () => {
          const all = [fbConnA, igConnA, fbConnB];
          return all.filter((c) => {
            const matchWs = query.workspaceId
              ? c.workspaceId.equals(query.workspaceId)
              : true;
            const matchId = query._id?.$in
              ? query._id.$in.some((id) => id.equals(c._id))
              : true;
            return matchWs && matchId;
          });
        },
      }),
      updateOne: async (filter: unknown, update: Record<string, unknown>) => {
        connUpdates.push({ filter, update });
      },
    },
    mediaAssets: {
      find: () => ({ toArray: async () => [] }),
    },
    publishBatches: {
      findOne: async (query: {
        workspaceId: ObjectId;
        idempotencyKey: string;
      }) =>
        batchesStore.find(
          (b) =>
            (b.workspaceId as ObjectId).equals(query.workspaceId) &&
            b.idempotencyKey === query.idempotencyKey
        ) || null,
      insertOne: async (doc: Record<string, unknown>) => {
        const id = new ObjectId();
        batchesStore.push({ ...doc, _id: id });
        return { insertedId: id };
      },
      updateOne: async (
        filter: { _id: ObjectId },
        update: { $set: Record<string, unknown> }
      ) => {
        const found = batchesStore.find((b) =>
          (b._id as ObjectId).equals(filter._id)
        );
        if (found) Object.assign(found, update.$set);
      },
    },
    publishRecords: {
      find: (query: { workspaceId: ObjectId; batchId: ObjectId }) => ({
        sort: () => ({
          toArray: async () =>
            recordsStore.filter(
              (r) =>
                (r.workspaceId as ObjectId).equals(query.workspaceId) &&
                (r.batchId as ObjectId).equals(query.batchId)
            ),
        }),
      }),
      insertOne: async (doc: Record<string, unknown>) => {
        const id = new ObjectId();
        recordsStore.push({ ...doc, _id: id });
        return { insertedId: id };
      },
      updateOne: async (
        filter: { _id: ObjectId },
        update: { $set: Record<string, unknown> }
      ) => {
        const found = recordsStore.find((r) =>
          (r._id as ObjectId).equals(filter._id)
        );
        if (found) Object.assign(found, update.$set);
      },
    },
  }),
}));

vi.mock("@/Backend/Meta/facebookPublisher", () => ({
  publishToFacebookPage: vi.fn(async () => ({
    metaPostId: "fb_post_111",
    postUrl: "https://www.facebook.com/fb_page_a/posts/111",
  })),
}));

vi.mock("@/Backend/Meta/instagramPublisher", () => ({
  publishToInstagramAccount: vi.fn(async () => {
    const { MetaApiError } = await import("@/Backend/Meta/graphClient");
    throw new MetaApiError(
      401,
      { code: 190, message: "Error validating access token: Session expired." },
      "Token expired"
    );
  }),
}));

import { executeMultiPlatformPublish } from "@/Backend/Publisher/publishOrchestrator";
import { publishToFacebookPage } from "@/Backend/Meta/facebookPublisher";

describe("Multi-Tenant Isolation, Partial Failure & Idempotency", () => {
  beforeEach(() => {
    batchesStore.length = 0;
    recordsStore.length = 0;
    connUpdates.length = 0;
    vi.clearAllMocks();
  });

  it("prevents Tenant A from publishing to Tenant B's connected account", async () => {
    await expect(
      executeMultiPlatformPublish({
        workspaceId: wsA.toHexString(),
        userId: userA.toHexString(),
        idempotencyKey: "key-cross-tenant-1",
        content: "Unauthorized attempt",
        selectedConnectionIds: [fbConnB._id.toHexString()],
        mediaAssetIds: [],
      })
    ).rejects.toThrow(/do not belong to your workspace/i);
  });

  it("handles independent partial success (FB succeeds, IG fails & marks connection expired) and deduplicates retries", async () => {
    const res1 = await executeMultiPlatformPublish({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      idempotencyKey: "key-partial-1234",
      content: "Cross platform launch",
      selectedConnectionIds: [
        fbConnA._id.toHexString(),
        igConnA._id.toHexString(),
      ],
      mediaAssetIds: [],
    });

    expect(res1.deduplicated).toBe(false);
    expect(res1.batch.status).toBe("partial");
    expect(res1.batch.records).toHaveLength(2);

    const fbRec = res1.batch.records.find((r) => r.platform === "facebook");
    const igRec = res1.batch.records.find((r) => r.platform === "instagram");
    expect(fbRec?.status).toBe("published");
    expect(fbRec?.metaPostId).toBe("fb_post_111");
    expect(igRec?.status).toBe("failed");
    expect(igRec?.errorCode).toBe("190");

    // Token expiration error (190) marks IG connection status as "expired"
    expect(connUpdates.length).toBe(1);
    expect((connUpdates[0].update as { $set: { status: string } }).$set.status).toBe(
      "expired"
    );

    // Retry with same idempotencyKey must NOT call Facebook publisher again
    const res2 = await executeMultiPlatformPublish({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      idempotencyKey: "key-partial-1234",
      content: "Cross platform launch",
      selectedConnectionIds: [
        fbConnA._id.toHexString(),
        igConnA._id.toHexString(),
      ],
      mediaAssetIds: [],
    });

    expect(res2.deduplicated).toBe(true);
    expect(res2.batch.id).toBe(res1.batch.id);
    expect(publishToFacebookPage).toHaveBeenCalledTimes(1);
  });

  it("applies optional per-platform custom captions when publishing across Multi-Platform destinations", async () => {
    const res = await executeMultiPlatformPublish({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      idempotencyKey: "key-custom-captions-1",
      content: "Fallback shared caption",
      platformContents: {
        facebook: "Longer Facebook announcement with link details",
        instagram: "Short IG caption #adstudiox",
      },
      selectedConnectionIds: [
        fbConnA._id.toHexString(),
        igConnA._id.toHexString(),
      ],
      mediaAssetIds: [],
    });

    const fbRec = res.batch.records.find((r) => r.platform === "facebook");
    const igRec = res.batch.records.find((r) => r.platform === "instagram");
    expect(fbRec?.content).toBe("Longer Facebook announcement with link details");
    expect(igRec?.content).toBe("Short IG caption #adstudiox");
    expect(publishToFacebookPage).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "Longer Facebook announcement with link details",
      })
    );
  });
});

