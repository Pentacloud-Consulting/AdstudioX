import crypto from "crypto";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/Backend/Security/crypto";

const wsA = new ObjectId();
const wsB = new ObjectId();
const connIgAId = new ObjectId();
const connFbAId = new ObjectId();
const connFbBId = new ObjectId();

const appConfigStore: Array<Record<string, unknown>> = [];
const metaConnStore: Array<Record<string, unknown>> = [];
const socialConnStore: Array<Record<string, unknown>> = [];
const mediaAssetStore: Array<Record<string, unknown>> = [];
const inboxThreadsStore: Array<Record<string, unknown>> = [];
const inboxMessagesStore: Array<Record<string, unknown>> = [];

function matchSingle(doc: Record<string, unknown>, key: string, val: unknown): boolean {
  if (val instanceof ObjectId) {
    return doc[key] instanceof ObjectId && (doc[key] as ObjectId).equals(val);
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    const ops = val as Record<string, unknown>;
    if ("$in" in ops) {
      const arr = (ops.$in as unknown[]) || [];
      return arr.some((item) =>
        item instanceof ObjectId
          ? doc[key] instanceof ObjectId && (doc[key] as ObjectId).equals(item)
          : doc[key] === item
      );
    }
    if ("$ne" in ops) {
      return doc[key] !== ops.$ne;
    }
    if ("$gte" in ops) {
      const left = doc[key] instanceof Date ? (doc[key] as Date).getTime() : Number(doc[key]);
      const right =
        ops.$gte instanceof Date ? (ops.$gte as Date).getTime() : Number(ops.$gte);
      return left >= right;
    }
    if ("$gt" in ops) {
      const left = doc[key] instanceof Date ? (doc[key] as Date).getTime() : Number(doc[key]);
      const right = ops.$gt instanceof Date ? (ops.$gt as Date).getTime() : Number(ops.$gt);
      return left > right;
    }
  }
  return doc[key] === val;
}

function matchQuery(
  doc: Record<string, unknown>,
  query: Record<string, unknown>
): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (k === "$or" && Array.isArray(v)) {
      return (v as Array<Record<string, unknown>>).some((sub) =>
        matchQuery(doc, sub)
      );
    }
    return matchSingle(doc, k, v);
  });
}

function makeCollection(store: Array<Record<string, unknown>>) {
  return {
    findOne: async (
      query: Record<string, unknown>,
      options?: { sort?: Record<string, 1 | -1> }
    ) => {
      let matches = store.filter((d) => matchQuery(d, query));
      if (options?.sort) {
        const [[field, dir]] = Object.entries(options.sort);
        matches = [...matches].sort((a, b) => {
          const av = a[field] instanceof Date ? (a[field] as Date).getTime() : Number(a[field]);
          const bv = b[field] instanceof Date ? (b[field] as Date).getTime() : Number(b[field]);
          return dir === -1 ? bv - av : av - bv;
        });
      }
      return matches[0] || null;
    },
    find: (query: Record<string, unknown>) => {
      let matches = store.filter((d) => matchQuery(d, query));
      const chain = {
        sort(sortSpec: Record<string, 1 | -1>) {
          const [[field, dir]] = Object.entries(sortSpec);
          matches = [...matches].sort((a, b) => {
            const av =
              a[field] instanceof Date ? (a[field] as Date).getTime() : Number(a[field]);
            const bv =
              b[field] instanceof Date ? (b[field] as Date).getTime() : Number(b[field]);
            return dir === -1 ? bv - av : av - bv;
          });
          return chain;
        },
        limit(n: number) {
          matches = matches.slice(0, n);
          return chain;
        },
        async toArray() {
          return matches;
        },
      };
      return chain;
    },
    insertOne: async (doc: Record<string, unknown>) => {
      const created = { _id: new ObjectId(), ...doc };
      store.push(created);
      return { insertedId: created._id };
    },
    updateOne: async (
      filter: Record<string, unknown>,
      update: {
        $set?: Record<string, unknown>;
        $setOnInsert?: Record<string, unknown>;
        $inc?: Record<string, number>;
      },
      options?: { upsert?: boolean }
    ) => {
      const idx = store.findIndex((d) => matchQuery(d, filter));
      if (idx >= 0) {
        if (update.$set) Object.assign(store[idx], update.$set);
        if (update.$inc) {
          for (const [k, delta] of Object.entries(update.$inc)) {
            store[idx][k] = Number(store[idx][k] || 0) + delta;
          }
        }
        return { matchedCount: 1, upsertedCount: 0 };
      }
      if (options?.upsert) {
        const created: Record<string, unknown> = {
          _id: new ObjectId(),
          ...(update.$setOnInsert || {}),
          ...(update.$set || {}),
        };
        if (update.$inc) {
          for (const [k, delta] of Object.entries(update.$inc)) {
            created[k] = Number(created[k] || 0) + delta;
          }
        }
        store.push(created);
        return { matchedCount: 0, upsertedCount: 1, upsertedId: created._id };
      }
      return { matchedCount: 0, upsertedCount: 0 };
    },
    findOneAndUpdate: async (
      filter: Record<string, unknown>,
      update: {
        $set?: Record<string, unknown>;
        $setOnInsert?: Record<string, unknown>;
      },
      options?: { upsert?: boolean }
    ) => {
      if (update.$set && update.$setOnInsert) {
        for (const key of Object.keys(update.$set)) {
          if (key in update.$setOnInsert) {
            throw new Error(
              `Updating the path '${key}' would create a conflict at '${key}'`
            );
          }
        }
      }
      const idx = store.findIndex((d) => matchQuery(d, filter));
      if (idx >= 0) {
        Object.assign(store[idx], update.$set || {});
        return store[idx];
      }
      if (options?.upsert) {
        const created: Record<string, unknown> = {
          _id: new ObjectId(),
          ...(update.$setOnInsert || {}),
          ...(update.$set || {}),
        };
        store.push(created);
        return created;
      }
      return null;
    },
    deleteOne: async (filter: Record<string, unknown>) => {
      const idx = store.findIndex((d) => matchQuery(d, filter));
      if (idx >= 0) {
        store.splice(idx, 1);
        return { deletedCount: 1 };
      }
      return { deletedCount: 0 };
    },
    deleteMany: async (filter: Record<string, unknown>) => {
      let deletedCount = 0;
      for (let i = store.length - 1; i >= 0; i--) {
        if (matchQuery(store[i], filter)) {
          store.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
  };
}

vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    metaAppConfigs: makeCollection(appConfigStore),
    metaConnections: makeCollection(metaConnStore),
    socialConnections: makeCollection(socialConnStore),
    mediaAssets: makeCollection(mediaAssetStore),
    inboxThreads: makeCollection(inboxThreadsStore),
    inboxMessages: makeCollection(inboxMessagesStore),
  }),
}));

const metaGraphFetchMock = vi.fn();

vi.mock("@/Backend/Meta/graphClient", () => ({
  MetaApiError: class MetaApiError extends Error {
    status: number;
    code?: number;
    errorSubcode?: number;
    constructor(
      message: string,
      opts?: { status?: number; code?: number; errorSubcode?: number }
    ) {
      super(message);
      this.status = opts?.status || 400;
      this.code = opts?.code;
      this.errorSubcode = opts?.errorSubcode;
    }
  },
  metaGraphFetch: (...args: unknown[]) => metaGraphFetchMock(...args),
}));

import {
  createOrReplyPostComment,
  deleteInboxComment,
  getInboxThreadMessages,
  getOrSyncPostComments,
  listWorkspaceInbox,
  processMetaWebhookEvent,
  replyToInboxThread,
  syncWorkspaceInbox,
  verifyMetaWebhookSignature,
} from "@/Backend/Meta/inbox";

function signPayload(rawBody: string, secret: string): string {
  const sig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${sig}`;
}

describe("Meta Unified Comments & DM Inbox", () => {
  beforeEach(() => {
    appConfigStore.length = 0;
    metaConnStore.length = 0;
    socialConnStore.length = 0;
    mediaAssetStore.length = 0;
    inboxThreadsStore.length = 0;
    inboxMessagesStore.length = 0;
    metaGraphFetchMock.mockReset();

    appConfigStore.push(
      {
        _id: new ObjectId(),
        workspaceId: wsA,
        appId: "app-ws-a",
        encryptedAppSecret: encryptSecret("secret-ws-a"),
      },
      {
        _id: new ObjectId(),
        workspaceId: wsB,
        appId: "app-ws-b",
        encryptedAppSecret: encryptSecret("secret-ws-b"),
      }
    );

    socialConnStore.push(
      {
        _id: connIgAId,
        workspaceId: wsA,
        platform: "instagram",
        authMethod: "facebook_login",
        externalAccountId: "ig-acct-1",
        accountName: "adstudioxofficial",
        username: "adstudioxofficial",
        linkedPageId: "fb-page-1",
        encryptedAccessToken: encryptSecret("ig-user-token-a"),
        status: "connected",
      },
      {
        _id: connFbAId,
        workspaceId: wsA,
        platform: "facebook",
        authMethod: "facebook_login",
        externalAccountId: "fb-page-1",
        accountName: "Ad Studio Page",
        encryptedAccessToken: encryptSecret("fb-page-token-a"),
        status: "connected",
      },
      {
        _id: connFbBId,
        workspaceId: wsB,
        platform: "facebook",
        authMethod: "facebook_login",
        externalAccountId: "fb-page-99",
        accountName: "Other Tenant Page",
        encryptedAccessToken: encryptSecret("fb-page-token-b"),
        status: "connected",
      }
    );
  });

  it("validates X-Hub-Signature-256 HMAC signatures strictly", () => {
    const payload = JSON.stringify({ object: "page", entry: [] });
    const sig = signPayload(payload, "my-app-secret");

    expect(verifyMetaWebhookSignature(payload, sig, "my-app-secret")).toBe(true);
    expect(verifyMetaWebhookSignature(payload, sig, "wrong-secret")).toBe(false);
    expect(verifyMetaWebhookSignature(payload, null, "my-app-secret")).toBe(false);
    expect(
      verifyMetaWebhookSignature(payload + " ", sig, "my-app-secret")
    ).toBe(false);
  });

  it("processes and deduplicates signed Meta webhooks with strict workspace isolation", async () => {
    const rawBody = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "fb-page-1",
          messaging: [
            {
              sender: { id: "cust-psid-1" },
              recipient: { id: "fb-page-1" },
              timestamp: 1765200000000,
              message: {
                mid: "m_dm_unique_1",
                text: "Hello! Do you support Meta campaigns?",
              },
            },
          ],
        },
      ],
    });

    // Reject tampered signature
    await expect(
      processMetaWebhookEvent({
        rawBody,
        signatureHeader: signPayload(rawBody, "wrong-secret"),
      })
    ).rejects.toThrow(/signature/i);

    metaGraphFetchMock.mockResolvedValue({
      name: "Jane Customer",
      profile_pic: "https://cdn.example/jane.jpg",
    });

    const validSig = signPayload(rawBody, "secret-ws-a");
    const first = await processMetaWebhookEvent({
      rawBody,
      signatureHeader: validSig,
    });
    expect(first.processed).toBe(1);

    // Deliver identical webhook twice -> deduplicates without incrementing unreadCount
    const duplicate = await processMetaWebhookEvent({
      rawBody,
      signatureHeader: validSig,
    });
    expect(duplicate.processed).toBe(0);

    const inboxA = await listWorkspaceInbox({
      workspaceId: wsA.toHexString(),
      filter: "fb_messages",
    });
    expect(inboxA.threads).toHaveLength(1);
    expect(inboxA.threads[0].unreadCount).toBe(1);
    expect(inboxA.threads[0].participantName).toContain("Messenger User");
    expect(inboxA.counts.totalUnread).toBe(1);

    // Multi-tenant check: Workspace B sees zero threads from Workspace A
    const inboxB = await listWorkspaceInbox({
      workspaceId: wsB.toHexString(),
    });
    expect(inboxB.threads).toHaveLength(0);
    expect(inboxB.counts.totalUnread).toBe(0);
  });

  it("syncs IG comments + nested replies, FB comments, and DMs into filter buckets", async () => {
    metaGraphFetchMock.mockImplementation(
      async (endpoint: string, options?: { query?: Record<string, string> }) => {
        if (endpoint === "/fb-page-1") {
          return { access_token: "fb-page-token-a" };
        }
        if (endpoint === "/ig-acct-1/media") {
          return {
            data: [
              {
                id: "ig-post-1",
                caption: "Launch Carousel",
                media_url: "https://cdn.example/ig1.jpg",
                permalink: "https://instagram.com/p/ig1",
                timestamp: "2026-12-08T10:00:00Z",
              },
            ],
          };
        }
        if (endpoint === "/ig-post-1/comments") {
          return {
            data: [
              {
                id: "ig-c-1",
                text: "Looks clean!",
                username: "alex_dev",
                timestamp: "2026-12-08T11:00:00Z",
                from: { id: "ig-user-99", username: "alex_dev" },
                replies: {
                  data: [
                    {
                      id: "ig-c-2",
                      text: "Thanks Alex!",
                      username: "adstudioxofficial",
                      timestamp: "2026-12-08T11:05:00Z",
                      from: { id: "ig-acct-1", username: "adstudioxofficial" },
                    },
                  ],
                },
              },
            ],
          };
        }
        if (endpoint === "/fb-page-1/conversations" && options?.query?.platform === "instagram") {
          return {
            data: [
              {
                id: "ig-conv-1",
                updated_time: "2026-12-08T12:00:00Z",
                participants: {
                  data: [
                    { id: "ig-acct-1", username: "adstudioxofficial" },
                    { id: "ig-sender-77", name: "Maya Studio", username: "mayastudio" },
                  ],
                },
                messages: {
                  data: [
                    {
                      id: "ig-dm-1",
                      message: "Can I get a demo?",
                      created_time: "2026-12-08T12:00:00Z",
                      from: { id: "ig-sender-77", name: "Maya Studio", username: "mayastudio" },
                    },
                  ],
                },
              },
            ],
          };
        }
        if (endpoint === "/fb-page-1/published_posts") {
          return {
            data: [
              {
                id: "fb-post-1",
                message: "FB Announcement",
                full_picture: "https://cdn.example/fb1.jpg",
                permalink_url: "https://facebook.com/fb1",
                created_time: "2026-12-08T09:00:00Z",
              },
            ],
          };
        }
        if (endpoint === "/fb-post-1/comments") {
          return {
            data: [
              {
                id: "fb-c-1",
                message: "Great update!",
                created_time: "2026-12-08T09:30:00Z",
                from: { id: "fb-user-5", name: "Sam Lee" },
              },
            ],
          };
        }
        if (endpoint === "/fb-page-1/conversations") {
          return { data: [] };
        }
        return { data: [] };
      }
    );

    const syncRes = await syncWorkspaceInbox({ workspaceId: wsA.toHexString() });
    expect(syncRes.newItemsCount).toBe(4);

    const all = await listWorkspaceInbox({
      workspaceId: wsA.toHexString(),
      filter: "all",
    });
    expect(all.counts.igComments).toBe(1);
    expect(all.counts.fbComments).toBe(1);
    expect(all.counts.igDms).toBe(1);
    expect(all.counts.fbMessages).toBe(0);

    const igOnly = await listWorkspaceInbox({
      workspaceId: wsA.toHexString(),
      filter: "ig_comments",
    });
    expect(igOnly.threads).toHaveLength(1);
    const details = await getInboxThreadMessages({
      workspaceId: wsA.toHexString(),
      threadId: igOnly.threads[0].id,
      markRead: true,
    });
    expect(details.messages).toHaveLength(2);
    expect(details.messages[1].parentExternalId).toBe("ig-c-1");
    expect(details.thread.unreadCount).toBe(0);
  });

  it("replies to comments & DMs within 24h window, rejects expired DM window, and deletes comments safely", async () => {
    const commentThreadId = new ObjectId();
    const dmThreadId = new ObjectId();
    const commentMsgId = new ObjectId();

    inboxThreadsStore.push(
      {
        _id: commentThreadId,
        workspaceId: wsA,
        connectionId: connIgAId,
        platform: "instagram",
        channelType: "comment",
        externalThreadId: "ig-post-2",
        externalPostId: "ig-post-2",
        participantId: "ig-u-1",
        participantName: "carol",
        lastMessageText: "Price please?",
        lastMessageAt: new Date(),
        unreadCount: 1,
        isRead: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: dmThreadId,
        workspaceId: wsA,
        connectionId: connFbAId,
        platform: "facebook",
        channelType: "dm",
        externalThreadId: "fb-dm-thread",
        participantId: "fb-psid-22",
        participantName: "David",
        lastMessageText: "Hi there",
        lastMessageAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        messagingWindowExpiresAt: new Date(Date.now() + 20 * 60 * 60 * 1000),
        unreadCount: 1,
        isRead: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );

    inboxMessagesStore.push({
      _id: commentMsgId,
      workspaceId: wsA,
      connectionId: connIgAId,
      threadId: commentThreadId,
      platform: "instagram",
      channelType: "comment",
      externalMessageId: "ig-comment-100",
      parentExternalId: null,
      senderId: "ig-u-1",
      senderName: "carol",
      isIncoming: true,
      text: "Price please?",
      attachments: [],
      status: "received",
      sentAt: new Date(),
      createdAt: new Date(),
    });

    metaGraphFetchMock.mockImplementation(
      async (endpoint: string, options?: { method?: string }) => {
        if (endpoint === "/fb-page-1") return { access_token: "fb-page-token-a" };
        if (endpoint === "/ig-comment-100/replies" && options?.method === "POST") {
          return { id: "ig-comment-reply-200" };
        }
        if (endpoint === "/fb-page-1/messages" && options?.method === "POST") {
          return { message_id: "fb-dm-sent-1" };
        }
        if (endpoint === "/ig-comment-100" && options?.method === "DELETE") {
          return { success: true };
        }
        return {};
      }
    );

    // Cross-tenant reply is rejected before Graph API call
    await expect(
      replyToInboxThread({
        workspaceId: wsB.toHexString(),
        threadId: commentThreadId.toHexString(),
        text: "Unauthorized hijack",
      })
    ).rejects.toThrow(/not found/i);

    // Reply to IG comment
    const commentReply = await replyToInboxThread({
      workspaceId: wsA.toHexString(),
      threadId: commentThreadId.toHexString(),
      text: "Check your DMs!",
      replyToCommentId: "ig-comment-100",
    });
    expect(commentReply.externalMessageId).toBe("ig-comment-reply-200");
    expect(commentReply.isIncoming).toBe(false);

    // Reply to Messenger DM inside 24h window
    const dmReply = await replyToInboxThread({
      workspaceId: wsA.toHexString(),
      threadId: dmThreadId.toHexString(),
      text: "Happy to help!",
    });
    expect(dmReply.externalMessageId).toBe("fb-dm-sent-1");

    // Expire DM window and verify Meta 24h policy enforcement
    inboxThreadsStore[1].messagingWindowExpiresAt = new Date(
      Date.now() - 60 * 1000
    );
    await expect(
      replyToInboxThread({
        workspaceId: wsA.toHexString(),
        threadId: dmThreadId.toHexString(),
        text: "Outside 24h window",
      })
    ).rejects.toThrow(/24-hour standard messaging window/i);

    // Delete original comment (also cascades local reply)
    const deleted = await deleteInboxComment({
      workspaceId: wsA.toHexString(),
      messageId: commentMsgId.toHexString(),
    });
    expect(deleted.deletedId).toBe(commentMsgId.toHexString());
    const remainingForCommentThread = inboxMessagesStore.filter(
      (m) => (m.threadId as ObjectId).equals(commentThreadId)
    );
    expect(remainingForCommentThread).toHaveLength(0);
  });

  it("loads per-post comments and supports contextual top-level comments & replies inside Instagram/Facebook post modals", async () => {
    metaGraphFetchMock.mockImplementation(
      async (endpoint: string, options?: { method?: string }) => {
        if (endpoint === "/ig-post-modal-1/comments" && options?.method === "GET") {
          return {
            data: [
              {
                id: "ig-mc-1",
                text: "Awesome shot!",
                username: "designfan",
                timestamp: "2026-12-09T09:00:00Z",
                from: { id: "ig-fan-1", username: "designfan" },
              },
            ],
          };
        }
        if (endpoint === "/ig-mc-1/replies" && options?.method === "POST") {
          return { id: "ig-mc-reply-2" };
        }
        if (endpoint === "/ig-post-modal-1/comments" && options?.method === "POST") {
          return { id: "ig-mc-top-3" };
        }
        return { data: [] };
      }
    );

    const synced = await getOrSyncPostComments({
      workspaceId: wsA.toHexString(),
      connectionId: connIgAId.toHexString(),
      externalPostId: "ig-post-modal-1",
    });
    expect(synced.comments).toHaveLength(1);
    expect(synced.comments[0].text).toBe("Awesome shot!");

    const replied = await createOrReplyPostComment({
      workspaceId: wsA.toHexString(),
      connectionId: connIgAId.toHexString(),
      externalPostId: "ig-post-modal-1",
      text: "Thank you!",
      replyToCommentId: "ig-mc-1",
    });
    expect(replied.comment.parentExternalId).toBe("ig-mc-1");

    const topLevel = await createOrReplyPostComment({
      workspaceId: wsA.toHexString(),
      connectionId: connIgAId.toHexString(),
      externalPostId: "ig-post-modal-1",
      text: "Drop a comment below!",
    });
    expect(topLevel.comment.parentExternalId).toBeNull();

    // Workspace B cannot access Workspace A's connection post comments
    await expect(
      getOrSyncPostComments({
        workspaceId: wsB.toHexString(),
        connectionId: connIgAId.toHexString(),
        externalPostId: "ig-post-modal-1",
      })
    ).rejects.toThrow(/not found/i);
  });
});
