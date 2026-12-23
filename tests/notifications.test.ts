import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Doc = Record<string, unknown>;

/** Small in-memory stand-in for the MongoDB calls the notification code makes. */
const h = vi.hoisted(() => ({
  platform: new Map<string, Doc[]>(),
  client: new Map<string, Doc[]>(),
  usage: { memberCallsToday: 0, appCallsToday: 0 },
  linkedInConnected: true,
  pages: [{ organizationId: "77", name: "Demo Company" }],
  linkedInPosts: [] as Doc[],
  linkedInCounts: { reactionCount: 0, commentCount: 0 },
  linkedInCalls: 0,
  graph: vi.fn(),
  inboxSync: vi.fn(),
  approvals: [] as Doc[],
  session: null as Doc | null,
}));

function comparable(v: unknown): unknown {
  if (v instanceof Date) return v.getTime();
  if (v instanceof ObjectId) return v.toHexString();
  return v ?? null;
}

function matches(doc: Doc, filter: Doc): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    const value = comparable(doc[key]);
    const isOps =
      cond !== null &&
      typeof cond === "object" &&
      !(cond instanceof Date) &&
      !(cond instanceof ObjectId);
    if (!isOps) return value === comparable(cond);
    return Object.entries(cond as Doc).every(([op, raw]) => {
      if (op === "$in") return (raw as unknown[]).map(comparable).includes(value);
      const target = comparable(raw) as number;
      if (op === "$gte") return (value as number) >= target;
      if (op === "$lte") return (value as number) <= target;
      throw new Error(`Unsupported operator ${op}`);
    });
  });
}

function applyUpdate(doc: Doc, update: Record<string, Doc>, inserted: boolean) {
  Object.assign(doc, update.$set ?? {});
  if (inserted) Object.assign(doc, update.$setOnInsert ?? {});
  for (const [key, raw] of Object.entries(update.$push ?? {})) {
    const { $each, $slice } = raw as { $each: unknown[]; $slice: number };
    doc[key] = [...((doc[key] as unknown[]) ?? []), ...$each].slice($slice);
  }
}

function collection(source: Map<string, Doc[]>, name: string) {
  if (!source.has(name)) source.set(name, []);
  const docs = source.get(name)!;
  const upsert = (filter: Doc, update: Record<string, Doc>, allow?: boolean) => {
    let doc = docs.find((d) => matches(d, filter));
    const inserted = !doc && Boolean(allow);
    if (inserted) {
      doc = { _id: filter._id };
      docs.push(doc);
    }
    if (doc) applyUpdate(doc, update, inserted);
    return { doc: doc ?? null, inserted };
  };
  return {
    createIndex: async () => "ok",
    insertOne: async (doc: Doc) => {
      if (docs.some((d) => d._id === doc._id)) {
        throw Object.assign(new Error("E11000"), { code: 11000 });
      }
      docs.push({ ...doc });
    },
    findOne: async (filter: Doc) => docs.find((d) => matches(d, filter)) ?? null,
    updateOne: async (f: Doc, u: Record<string, Doc>, o?: { upsert?: boolean }) => {
      const { doc, inserted } = upsert(f, u, o?.upsert);
      return { matchedCount: doc && !inserted ? 1 : 0 };
    },
    findOneAndUpdate: async (
      f: Doc,
      u: Record<string, Doc>,
      o?: { upsert?: boolean }
    ) => upsert(f, u, o?.upsert).doc,
    find: (filter: Doc) => {
      let rows = docs.filter((d) => matches(d, filter));
      const cursor = {
        sort: (spec: Record<string, number>) => {
          const [key, dir] = Object.entries(spec)[0];
          rows = [...rows].sort(
            (a, b) =>
              dir *
              ((comparable(a[key]) as number) - (comparable(b[key]) as number))
          );
          return cursor;
        },
        limit: (n: number) => {
          rows = rows.slice(0, n);
          return cursor;
        },
        toArray: async () => rows,
      };
      return cursor;
    },
  };
}

vi.mock("@/Backend/DB/mongodb", () => ({
  isPlatformMongoConfigured: () => true,
  getPlatformDb: async () => ({
    databaseName: "test",
    collection: (name: string) => collection(h.platform, name),
  }),
}));
vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    socialConnections: collection(h.client, "social_connections"),
    inboxMessages: collection(h.client, "inbox_messages"),
    inboxThreads: collection(h.client, "inbox_threads"),
    publishRecords: collection(h.client, "publish_records"),
    scheduledPosts: collection(h.client, "scheduled_posts"),
  }),
}));
vi.mock("@/Backend/LinkedIn/store", () => ({
  linkedInStore: {
    getConnectionByWorkspace: async () =>
      h.linkedInConnected ? { status: "connected" } : null,
    getOrganizationPagesByWorkspace: async () => h.pages,
  },
}));
vi.mock("@/Backend/LinkedIn/usage", () => ({
  getPersistedUsageSnapshot: async () => ({
    ...h.usage,
    memberDailyLimit: 100,
    appDailyLimit: 500,
  }),
}));
vi.mock("@/Backend/LinkedIn/community", () => ({
  listOrganizationPostsForClient: async () => {
    h.linkedInCalls += 1;
    return { posts: h.linkedInPosts };
  },
  getPostSocialMetadataForClient: async () => {
    h.linkedInCalls += 1;
    return h.linkedInCounts;
  },
}));
vi.mock("@/Backend/Meta/graphClient", () => ({ metaGraphFetch: h.graph }));
vi.mock("@/Backend/Meta/inbox", () => ({ syncWorkspaceInbox: h.inboxSync }));
vi.mock("@/Backend/Meta/httpError", () => ({
  handleApiError: (err: Error) =>
    Response.json({ error: err.message }, { status: 401 }),
}));
vi.mock("@/Backend/Security/crypto", () => ({ decryptSecret: () => "token" }));
vi.mock("@/Backend/Security/logger", () => ({ safeLog: () => {} }));
vi.mock("@/Backend/Publisher/approvals", () => ({
  listPostApprovals: async () => h.approvals,
  canReviewPostApprovals: (role: string) => role !== "editor",
}));
vi.mock("@/Backend/Auth/workspaceSession", () => ({
  requireWorkspaceSession: async () => {
    if (!h.session) throw new Error("Authentication required.");
    return h.session;
  },
}));

import { GET, POST } from "@/app/api/notifications/route";
import { getNotificationFeed } from "@/Backend/Notifications/feed";
import {
  claimSync,
  markAllNotificationsRead,
  markNotificationsRead,
} from "@/Backend/Notifications/store";
import {
  notifyLinkedInPostPublished,
  recordPostActivity,
  syncNotifications,
} from "@/Backend/Notifications/sync";

const WS = "64b000000000000000000001";
const OTHER_WS = "64b000000000000000000002";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

const ctx = (userId = "u1", role = "owner", workspaceId = WS) =>
  ({ userId, role, workspaceId, name: "Asha", email: "a@example.com" }) as never;

const account = {
  workspaceId: WS,
  platform: "linkedin" as const,
  accountId: "77",
  accountName: "Demo Company",
};
const post = (over: Doc = {}) =>
  ({
    postId: "p1",
    text: "Hello",
    createdAt: ago(60 * DAY),
    reactionCount: 0,
    commentCount: 0,
    ...over,
  }) as never;

const events = () => h.platform.get("notification_events") ?? [];
const seed = (name: string, doc: Doc) => {
  if (!h.client.has(name)) h.client.set(name, []);
  h.client.get(name)!.push(doc);
};
const connId = new ObjectId();
const addConnection = (platform: string, status = "connected") =>
  seed("social_connections", {
    _id: connId,
    workspaceId: new ObjectId(WS),
    platform,
    status,
    externalAccountId: "acc1",
    accountName: "My Page",
    encryptedAccessToken: "x",
  });
const addComment = (over: Doc = {}, isRead = false) => {
  const threadId = new ObjectId();
  seed("inbox_threads", {
    _id: threadId,
    workspaceId: new ObjectId(WS),
    externalPostId: "post9",
    isRead,
  });
  seed("inbox_messages", {
    _id: new ObjectId(),
    workspaceId: new ObjectId(WS),
    connectionId: connId,
    threadId,
    platform: "facebook",
    channelType: "comment",
    senderName: "Riya",
    isIncoming: true,
    text: "Nice post",
    sentAt: ago(HOUR),
    createdAt: ago(HOUR),
    ...over,
  });
};

beforeEach(() => {
  h.platform.clear();
  h.client.clear();
  h.usage = { memberCallsToday: 0, appCallsToday: 0 };
  h.linkedInConnected = true;
  h.linkedInPosts = [];
  h.linkedInCounts = { reactionCount: 0, commentCount: 0 };
  h.linkedInCalls = 0;
  h.approvals = [];
  h.session = null;
  h.graph.mockReset().mockResolvedValue({ data: [] });
  h.inboxSync.mockReset().mockResolvedValue({ newItemsCount: 0, warnings: [] });
});

describe("finding new activity", () => {
  it("does not announce old likes and comments on the first check", async () => {
    await recordPostActivity(
      account,
      [post({ reactionCount: 500, commentCount: 40 })],
      { trackComments: true }
    );
    expect(events()).toHaveLength(0);
  });

  it("announces only the increase, once", async () => {
    const check = (reactionCount: number, commentCount: number) =>
      recordPostActivity(account, [post({ reactionCount, commentCount })], {
        trackComments: true,
      });
    await check(5, 1);
    await check(8, 2);
    await check(8, 2);
    expect(events().map((e) => e.title)).toEqual([
      "3 new reactions on your post",
      "1 new comment on your post",
    ]);
  });

  it("stays quiet when likes go down", async () => {
    await recordPostActivity(account, [post({ reactionCount: 5 })], {
      trackComments: true,
    });
    await recordPostActivity(account, [post({ reactionCount: 3 })], {
      trackComments: true,
    });
    expect(events()).toHaveLength(0);
  });

  it("keeps the old counts when the platform sends none", async () => {
    const run = (reactionCount: number | null) =>
      recordPostActivity(
        account,
        [post({ reactionCount, commentCount: reactionCount })],
        { trackComments: true }
      );
    await run(5);
    await run(null);
    await run(5);
    expect(events()).toHaveLength(0);
  });

  it("announces a post made after the first check with all its likes", async () => {
    await recordPostActivity(account, [], { trackComments: true }, ago(HOUR));
    await recordPostActivity(
      account,
      [post({ postId: "new", createdAt: ago(HOUR / 2), reactionCount: 2 })],
      { trackComments: true }
    );
    expect(events().map((e) => e.kind)).toEqual(["post_published", "reaction"]);
  });
});

describe("checking the platforms", () => {
  it("lets only one of several simultaneous checks run", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => claimSync(WS, "linkedin", HOUR))
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("stops LinkedIn checks at half the daily limit", async () => {
    h.usage = { memberCallsToday: 50, appCallsToday: 50 };
    await syncNotifications(WS);
    expect(h.linkedInCalls).toBe(0);
    const linkedIn = (await getNotificationFeed(ctx())).channels[2];
    expect(linkedIn.notice).toContain("Paused until tomorrow");
  });

  it("does not check LinkedIn again until it is due", async () => {
    h.linkedInPosts = [
      { postUrn: "u1", text: "Hi", createdAt: null, lifecycleState: "PUBLISHED" },
      { postUrn: "u2", text: "Draft", createdAt: null, lifecycleState: "DRAFT" },
    ];
    await syncNotifications(WS);
    expect(h.linkedInCalls).toBe(2);
    await syncNotifications(WS);
    await syncNotifications(WS, { force: true });
    expect(h.linkedInCalls).toBe(2);
  });

  it("still checks comments when the Facebook posts call fails", async () => {
    addConnection("facebook");
    h.graph.mockRejectedValue(new Error("Graph down"));
    await syncNotifications(WS);
    expect(h.inboxSync).toHaveBeenCalledOnce();
    const facebook = (await getNotificationFeed(ctx())).channels[0];
    expect(facebook.notice).toContain("Could not check posts");
  });

  it("finds new Instagram likes", async () => {
    addConnection("instagram");
    const media = (like_count: number) => ({
      data: [
        { id: "m1", caption: "Sale", timestamp: ago(60 * DAY).toISOString(), like_count },
      ],
    });
    h.graph.mockResolvedValue(media(10));
    await syncNotifications(WS);
    h.platform.get("notification_syncs")!.forEach((s) => {
      s.startedAt = ago(DAY);
    });
    h.graph.mockResolvedValue(media(11));
    await syncNotifications(WS);
    expect(events().map((e) => e.title)).toEqual(["1 new like on your post"]);
  });
});

describe("the bell", () => {
  it("shows comments, messages and failed posts with the right links", async () => {
    addConnection("facebook");
    addComment();
    addComment({ channelType: "dm", sentAt: ago(2 * HOUR) });
    seed("publish_records", {
      _id: new ObjectId(),
      workspaceId: new ObjectId(WS),
      platform: "instagram",
      status: "failed",
      accountName: "My IG",
      content: "x",
      errorMessage: "Image too large",
      createdAt: ago(3 * HOUR),
    });
    const feed = await getNotificationFeed(ctx());
    expect(feed.items.map((i) => [i.title, i.href])).toEqual([
      ["Riya commented on your post", "/dashboard?tab=fb&postId=post9"],
      ["Riya sent you a message", "/dashboard?tab=fb&messages=1"],
      ["Post failed on Instagram", "/publisher"],
    ]);
    expect(feed.items[2].detail).toBe("Image too large");
    expect(feed.unreadCount).toBe(3);
  });

  it("never shows another workspace's activity", async () => {
    addComment();
    await notifyLinkedInPostPublished({
      workspaceId: WS,
      organizationId: "77",
      postUrn: "u1",
      text: "Hi",
    });
    const feed = await getNotificationFeed(ctx("u1", "owner", OTHER_WS));
    expect(feed.items).toHaveLength(0);
  });

  it("keeps read state separate for each user", async () => {
    addComment();
    const [item] = (await getNotificationFeed(ctx())).items;
    await markNotificationsRead(WS, "u1", [item.id]);
    expect((await getNotificationFeed(ctx("u1"))).unreadCount).toBe(0);
    expect((await getNotificationFeed(ctx("u2"))).unreadCount).toBe(1);
  });

  it("clears everything with mark all read, then counts late arrivals", async () => {
    addComment();
    await markAllNotificationsRead(WS, "u1");
    expect((await getNotificationFeed(ctx())).unreadCount).toBe(0);
    // Written an hour ago on Facebook, but only reaching us now.
    addComment({ createdAt: new Date(Date.now() + 1000) });
    expect((await getNotificationFeed(ctx())).unreadCount).toBe(1);
  });

  it("counts a comment as read once its inbox thread was opened", async () => {
    addComment({}, true);
    expect((await getNotificationFeed(ctx())).unreadCount).toBe(0);
  });

  it("shows a post published from AdStudioX only once", async () => {
    addConnection("facebook");
    seed("publish_records", {
      _id: new ObjectId(),
      workspaceId: new ObjectId(WS),
      platform: "facebook",
      externalAccountId: "acc1",
      status: "published",
      accountName: "My Page",
      content: "Big sale today",
      metaPostId: "123",
      createdAt: ago(HOUR),
      publishedAt: ago(HOUR),
    });
    h.graph.mockResolvedValue({
      data: [
        { id: "acc1_123", message: "Big sale today", created_time: ago(HOUR).toISOString() },
        { id: "acc1_999", message: "Posted on Facebook", created_time: ago(2 * HOUR).toISOString() },
      ],
    });
    await syncNotifications(WS);
    const feed = await getNotificationFeed(ctx());
    expect(feed.items.map((i) => i.detail)).toEqual([
      "Big sale today",
      "Posted on Facebook",
    ]);
  });

  it("does not repeat a LinkedIn post that the next check also finds", async () => {
    await notifyLinkedInPostPublished({
      workspaceId: WS,
      organizationId: "77",
      postUrn: "u1",
      text: "Hi",
    });
    h.linkedInPosts = [
      {
        postUrn: "u1",
        text: "Hi",
        createdAt: new Date().toISOString(),
        lifecycleState: "PUBLISHED",
      },
    ];
    await syncNotifications(WS);
    expect(events()).toHaveLength(1);
  });

  it("tells reviewers about requests and the author about the answer", async () => {
    const base = {
      id: "a1",
      title: "Launch",
      submittedByUserId: "author",
      submittedByName: "Sam",
      reviewedByUserId: null,
      updatedAt: ago(HOUR).toISOString(),
    };
    h.approvals = [{ ...base, status: "pending_approval" }];
    expect((await getNotificationFeed(ctx("boss"))).items).toHaveLength(1);
    expect((await getNotificationFeed(ctx("author"))).items).toHaveLength(0);
    expect((await getNotificationFeed(ctx("x", "editor"))).items).toHaveLength(0);
    h.approvals = [{ ...base, status: "approved", reviewedByUserId: "boss" }];
    expect((await getNotificationFeed(ctx("author", "editor"))).items[0].title).toBe(
      "Your post was approved"
    );
  });

  it("shows which channel needs reconnecting", async () => {
    addConnection("facebook", "expired");
    h.linkedInConnected = false;
    const { channels } = await getNotificationFeed(ctx());
    expect(channels.map((c) => c.health)).toEqual([
      "needs_reconnect",
      "not_connected",
      "not_connected",
    ]);
  });
});

describe("the API", () => {
  const send = (body: unknown) =>
    POST(
      new Request("http://localhost/api/notifications", {
        method: "POST",
        body: JSON.stringify(body),
      })
    );

  it("needs a signed-in user", async () => {
    expect((await GET()).status).toBe(401);
    expect((await send({ action: "read_all" })).status).toBe(401);
  });

  it("rejects bad requests", async () => {
    h.session = ctx();
    expect((await send({ action: "read", ids: [] })).status).toBe(400);
    expect((await send({ action: "read", ids: [5, null] })).status).toBe(400);
    expect((await send({ action: "delete" })).status).toBe(400);
    expect((await send(null)).status).toBe(400);
  });

  it("marks one item read", async () => {
    h.session = ctx();
    addComment();
    const before = await (await GET()).json();
    expect(before.unreadCount).toBe(1);
    expect((await send({ action: "read", ids: [before.items[0].id] })).status).toBe(200);
    expect((await (await GET()).json()).unreadCount).toBe(0);
  });
});
