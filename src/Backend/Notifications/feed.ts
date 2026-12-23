import { ObjectId } from "mongodb";
import {
  getCollections,
  type PublishRecordDoc,
  type SocialPlatform,
} from "@/Backend/DB/models";
import { linkedInStore } from "@/Backend/LinkedIn/store";
import {
  canReviewPostApprovals,
  listPostApprovals,
} from "@/Backend/Publisher/approvals";
import type { AuthenticatedWorkspaceContext } from "@/Backend/Auth/workspaceSession";
import { safeLog } from "@/Backend/Security/logger";
import {
  getNotificationCollections,
  getReadState,
  type NotificationEventDoc,
} from "./store";
import type {
  ChannelHealth,
  NotificationChannelStatus,
  NotificationFeed,
  NotificationItem,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
const FEED_WINDOW_MS = 30 * DAY_MS;
/** For someone opening the bell for the first time, older items count as read. */
const FIRST_VISIT_UNREAD_MS = 7 * DAY_MS;
const PER_SOURCE_LIMIT = 100;
const FEED_LIMIT = 100;
const SAME_POST_WINDOW_MS = 10 * 60 * 1000;

/** `arrivedAt` is when AdStudioX learned about it, which decides unread. */
type Draft = Omit<NotificationItem, "read" | "occurredAt"> & {
  occurredAt: Date;
  arrivedAt: Date;
  alreadyRead?: boolean;
};

function shorten(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function platformTab(platform: SocialPlatform | "linkedin"): string {
  return platform === "facebook" ? "fb" : platform;
}

function postHref(
  platform: SocialPlatform | "linkedin",
  postId?: string | null
): string {
  const base = `/dashboard?tab=${platformTab(platform)}`;
  return platform !== "linkedin" && postId
    ? `${base}&postId=${encodeURIComponent(postId)}`
    : base;
}

async function readInbox(wsId: ObjectId, since: Date): Promise<Draft[]> {
  const { inboxMessages, inboxThreads, socialConnections } =
    await getCollections();
  const messages = await inboxMessages
    .find({ workspaceId: wsId, isIncoming: true, sentAt: { $gte: since } })
    .sort({ sentAt: -1 })
    .limit(PER_SOURCE_LIMIT)
    .toArray();
  if (messages.length === 0) return [];

  const [threads, connections] = await Promise.all([
    inboxThreads
      .find({ workspaceId: wsId, _id: { $in: messages.map((m) => m.threadId) } })
      .toArray(),
    socialConnections.find({ workspaceId: wsId }).toArray(),
  ]);
  const threadById = new Map(threads.map((t) => [String(t._id), t]));
  const nameById = new Map(connections.map((c) => [String(c._id), c.accountName]));

  return messages.map((m) => {
    const thread = threadById.get(String(m.threadId));
    const isComment = m.channelType === "comment";
    const text = shorten(m.text || "");
    return {
      id: `inbox:${String(m._id)}`,
      platform: m.platform,
      kind: isComment ? "comment" : "message",
      title: isComment
        ? `${m.senderName} ${m.parentExternalId ? "replied to a comment" : "commented on your post"}`
        : `${m.senderName} sent you a message`,
      detail: text || (m.attachments?.length ? "Sent an attachment" : ""),
      accountName: nameById.get(String(m.connectionId)) ?? "",
      href: isComment
        ? postHref(m.platform, thread?.externalPostId)
        : `/dashboard?tab=${platformTab(m.platform)}&messages=1`,
      occurredAt: m.sentAt,
      arrivedAt: m.createdAt ?? m.sentAt,
      // Opening the conversation in the inbox also clears it here.
      alreadyRead: thread?.isRead === true,
    };
  });
}

async function readPublishing(
  wsId: ObjectId,
  since: Date
): Promise<{ drafts: Draft[]; records: PublishRecordDoc[] }> {
  const { publishRecords, scheduledPosts } = await getCollections();
  const [records, failedSchedules] = await Promise.all([
    publishRecords
      .find({
        workspaceId: wsId,
        status: { $in: ["published", "failed"] },
        createdAt: { $gte: since },
      })
      .sort({ createdAt: -1 })
      .limit(PER_SOURCE_LIMIT)
      .toArray(),
    // Failed before any account was tried, so there is no publish record for it.
    scheduledPosts
      .find({
        workspaceId: wsId,
        status: "failed",
        publishBatchId: null,
        updatedAt: { $gte: since },
      })
      .sort({ updatedAt: -1 })
      .limit(PER_SOURCE_LIMIT)
      .toArray(),
  ]);

  const drafts = records.map((r): Draft => {
    const label = r.platform === "facebook" ? "Facebook" : "Instagram";
    const failed = r.status === "failed";
    const at = r.publishedAt ?? r.createdAt;
    return {
      id: `publish:${String(r._id)}`,
      platform: r.platform,
      kind: failed ? "post_failed" : "post_published",
      title: failed ? `Post failed on ${label}` : `New post on ${label}`,
      detail: shorten(failed ? r.errorMessage || r.content : r.content),
      accountName: r.accountName,
      href: failed ? "/publisher" : postHref(r.platform, r.metaPostId),
      occurredAt: at,
      arrivedAt: at,
    };
  });

  for (const s of failedSchedules) {
    drafts.push({
      id: `schedule:${String(s._id)}:${s.updatedAt.getTime()}`,
      platform: "workspace",
      kind: "post_failed",
      title: "Scheduled post failed",
      detail: shorten(s.lastError || s.title || s.content),
      accountName: "",
      href: "/publisher",
      occurredAt: s.updatedAt,
      arrivedAt: s.updatedAt,
    });
  }
  return { drafts, records };
}

async function readEvents(
  workspaceId: string,
  since: Date
): Promise<NotificationEventDoc[]> {
  const { events } = await getNotificationCollections();
  return events
    .find({ workspaceId, occurredAt: { $gte: since } })
    .sort({ occurredAt: -1 })
    .limit(PER_SOURCE_LIMIT)
    .toArray();
}

/** True when a post found on the platform is one AdStudioX published itself. */
export function isOwnPublishedPost(
  event: Pick<
    NotificationEventDoc,
    "platform" | "kind" | "accountId" | "postId" | "occurredAt" | "detail"
  >,
  records: PublishRecordDoc[]
): boolean {
  if (event.kind !== "post_published") return false;
  return records.some((r) => {
    if (
      r.status !== "published" ||
      r.platform !== event.platform ||
      r.externalAccountId !== event.accountId
    ) {
      return false;
    }
    if (
      r.metaPostId &&
      (event.postId === r.metaPostId ||
        event.postId.endsWith(`_${r.metaPostId}`))
    ) {
      return true;
    }
    // Facebook gives a video and its Page post different ids: match time and text.
    const at = (r.publishedAt ?? r.createdAt).getTime();
    const text = shorten(r.content, 60).replace(/…$/, "");
    return (
      Math.abs(at - event.occurredAt.getTime()) <= SAME_POST_WINDOW_MS &&
      event.detail.startsWith(text) &&
      (text.length > 0 || event.detail.length === 0)
    );
  });
}

function eventToDraft(e: NotificationEventDoc): Draft {
  return {
    id: `event:${e._id}`,
    platform: e.platform,
    kind: e.kind,
    title: e.title,
    detail: e.detail,
    accountName: e.accountName,
    href: postHref(e.platform, e.postId),
    occurredAt: e.occurredAt,
    arrivedAt: e.createdAt,
  };
}

async function readApprovals(
  ctx: AuthenticatedWorkspaceContext,
  since: Date
): Promise<Draft[]> {
  const approvals = await listPostApprovals(ctx.workspaceId);
  const drafts: Draft[] = [];
  for (const a of approvals) {
    const at = new Date(a.updatedAt);
    if (at < since) continue;
    const pending = a.status === "pending_approval";
    // Reviewers hear about requests; the person who asked hears the answer.
    const relevant = pending
      ? canReviewPostApprovals(ctx.role) && a.submittedByUserId !== ctx.userId
      : a.submittedByUserId === ctx.userId && a.reviewedByUserId !== ctx.userId;
    if (!relevant) continue;
    drafts.push({
      id: `approval:${a.id}:${a.status}`,
      platform: "workspace",
      kind: "approval",
      title: pending
        ? `${a.submittedByName} asked you to approve a post`
        : a.status === "approved"
          ? "Your post was approved"
          : "Changes requested on your post",
      detail: shorten(
        a.reviewNote && !pending ? `${a.title}: ${a.reviewNote}` : a.title
      ),
      accountName: "",
      href: "/dashboard?tab=calendar",
      occurredAt: at,
      arrivedAt: at,
    });
  }
  return drafts;
}

async function readChannels(
  workspaceId: string,
  wsId: ObjectId
): Promise<NotificationChannelStatus[]> {
  const [{ socialConnections }, { syncs }] = await Promise.all([
    getCollections(),
    getNotificationCollections(),
  ]);
  const [connections, linkedIn, metaSync, linkedInSync] = await Promise.all([
    socialConnections.find({ workspaceId: wsId }).toArray(),
    linkedInStore.getConnectionByWorkspace(workspaceId, "community"),
    syncs.findOne({ _id: `${workspaceId}:meta` }),
    syncs.findOne({ _id: `${workspaceId}:linkedin` }),
  ]);

  const metaHealth = (platform: SocialPlatform): ChannelHealth => {
    const active = connections.filter(
      (c) => c.platform === platform && c.status !== "disconnected"
    );
    if (active.length === 0) return "not_connected";
    return active.some((c) => c.status !== "connected")
      ? "needs_reconnect"
      : "connected";
  };

  return [
    ...(["facebook", "instagram"] as const).map((platform) => ({
      platform,
      health: metaHealth(platform),
      lastCheckedAt: metaSync?.finishedAt?.toISOString() ?? null,
      notice: metaSync?.notices?.[platform] ?? null,
    })),
    {
      platform: "linkedin" as const,
      health: !linkedIn
        ? ("not_connected" as const)
        : linkedIn.status === "connected"
          ? ("connected" as const)
          : ("needs_reconnect" as const),
      lastCheckedAt: linkedInSync?.finishedAt?.toISOString() ?? null,
      notice: linkedInSync?.notices?.linkedin ?? null,
    },
  ];
}

/** Builds the bell for one signed-in user. One failing source never hides the rest. */
export async function getNotificationFeed(
  ctx: AuthenticatedWorkspaceContext,
  now: Date = new Date()
): Promise<NotificationFeed> {
  const wsId = new ObjectId(ctx.workspaceId);
  const since = new Date(now.getTime() - FEED_WINDOW_MS);
  const warnings: string[] = [];

  const attempt = async <T>(
    label: string,
    read: () => Promise<T>,
    fallback: T
  ): Promise<T> => {
    try {
      return await read();
    } catch (err) {
      warnings.push(`Could not load ${label}.`);
      safeLog("warn", "notifications.source_failed", {
        workspaceId: ctx.workspaceId,
        source: label,
        message: err instanceof Error ? err.message : "unknown",
      });
      return fallback;
    }
  };

  const unknownChannels: NotificationChannelStatus[] = (
    ["facebook", "instagram", "linkedin"] as const
  ).map((platform) => ({
    platform,
    health: "unknown",
    lastCheckedAt: null,
    notice: null,
  }));

  const [inbox, publishing, events, approvals, channels, readState] =
    await Promise.all([
      attempt("comments and messages", () => readInbox(wsId, since), []),
      attempt("published posts", () => readPublishing(wsId, since), {
        drafts: [],
        records: [],
      }),
      attempt("platform activity", () => readEvents(ctx.workspaceId, since), []),
      attempt("approvals", () => readApprovals(ctx, since), []),
      attempt(
        "channel status",
        () => readChannels(ctx.workspaceId, wsId),
        unknownChannels
      ),
      // Not wrapped: without it every item would wrongly show as unread.
      getReadState(ctx.workspaceId, ctx.userId),
    ]);

  const drafts = [
    ...inbox,
    ...publishing.drafts,
    ...events
      .filter((e) => !isOwnPublishedPost(e, publishing.records))
      .map(eventToDraft),
    ...approvals,
  ].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

  const readBefore = (
    readState.readAllBefore ?? new Date(now.getTime() - FIRST_VISIT_UNREAD_MS)
  ).getTime();

  const items = drafts.slice(0, FEED_LIMIT).map((draft): NotificationItem => {
    const { arrivedAt, alreadyRead, occurredAt, ...rest } = draft;
    // On a first visit, old comments pulled in just now should not count as new.
    const reference = readState.readAllBefore ? arrivedAt : occurredAt;
    return {
      ...rest,
      occurredAt: occurredAt.toISOString(),
      read:
        alreadyRead === true ||
        readState.readIds.has(draft.id) ||
        reference.getTime() <= readBefore,
    };
  });

  return {
    items,
    unreadCount: items.filter((i) => !i.read).length,
    channels,
    warnings,
  };
}
