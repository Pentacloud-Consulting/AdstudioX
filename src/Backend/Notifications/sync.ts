import { ObjectId } from "mongodb";
import {
  getCollections,
  type SocialConnectionDoc,
} from "@/Backend/DB/models";
import {
  getPostSocialMetadataForClient,
  listOrganizationPostsForClient,
} from "@/Backend/LinkedIn/community";
import { linkedInStore } from "@/Backend/LinkedIn/store";
import { getPersistedUsageSnapshot } from "@/Backend/LinkedIn/usage";
import { metaGraphFetch, type MetaHost } from "@/Backend/Meta/graphClient";
import { syncWorkspaceInbox } from "@/Backend/Meta/inbox";
import { decryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";
import {
  claimSync,
  finishSync,
  getNotificationCollections,
  saveNotificationEvent,
  type SyncedPlatform,
} from "./store";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const NEW_ACCOUNT_LOOKBACK_MS = 7 * DAY_MS;
const PREVIEW_CHARS = 90;

const META_SYNC_MINUTES = 10;
const META_FORCED_SYNC_MINUTES = 1;
const META_POSTS_PER_ACCOUNT = 15;

const DEFAULT_LINKEDIN_SYNC_MINUTES = 120;
const LINKEDIN_FORCED_SYNC_MINUTES = 15;
const LINKEDIN_POSTS_PER_PAGE = 3;
/** Background checks stop at half the daily LinkedIn limit; the rest is for users. */
const LINKEDIN_BUDGET_SHARE = 0.5;

export interface PostSnapshot {
  postId: string;
  text: string;
  createdAt: Date | null;
  /** null = the platform did not tell us, so nothing is compared or saved. */
  reactionCount: number | null;
  commentCount: number | null;
}

interface AccountRef {
  workspaceId: string;
  platform: SyncedPlatform;
  accountId: string;
  accountName: string;
}

const PLATFORM_LABEL: Record<SyncedPlatform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
};

function preview(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > PREVIEW_CHARS
    ? `${clean.slice(0, PREVIEW_CHARS - 1)}…`
    : clean;
}

function plural(count: number, word: string): string {
  return `${count} new ${word}${count === 1 ? "" : "s"}`;
}

function linkedInSyncMs(): number {
  const raw = Number.parseInt(
    process.env.LINKEDIN_NOTIFICATION_SYNC_MINUTES ?? "",
    10
  );
  const minutes =
    Number.isFinite(raw) && raw >= LINKEDIN_FORCED_SYNC_MINUTES
      ? raw
      : DEFAULT_LINKEDIN_SYNC_MINUTES;
  return minutes * MINUTE_MS;
}

/**
 * Compares the latest posts of one account with what we saw last time and saves
 * an event for each new post and each rise in reactions or comments.
 *
 * The first check of an account only records the starting counts, so connecting
 * an old Page does not flood the bell with years of likes.
 */
export async function recordPostActivity(
  account: AccountRef,
  snapshots: PostSnapshot[],
  options: { trackComments: boolean },
  now: Date = new Date()
): Promise<number> {
  const { accounts, posts } = await getNotificationCollections();
  const prefix = `${account.workspaceId}:${account.platform}`;

  const accountState = await accounts.findOneAndUpdate(
    { _id: `${prefix}:${account.accountId}` },
    {
      $setOnInsert: { workspaceId: account.workspaceId, firstSyncedAt: now },
      $set: { lastSyncedAt: now },
    },
    { upsert: true, returnDocument: "after" }
  );
  const firstSyncedAt = accountState?.firstSyncedAt ?? now;

  let saved = 0;
  const save = async (
    suffix: string,
    kind: "post_published" | "reaction" | "comment",
    title: string,
    snapshot: PostSnapshot,
    occurredAt: Date
  ) => {
    const inserted = await saveNotificationEvent({
      _id: `${prefix}:${suffix}`,
      workspaceId: account.workspaceId,
      platform: account.platform,
      kind,
      title,
      detail: preview(snapshot.text),
      accountId: account.accountId,
      accountName: account.accountName,
      postId: snapshot.postId,
      occurredAt,
    });
    if (inserted) saved += 1;
  };

  for (const snapshot of snapshots) {
    if (!snapshot.postId) continue;

    if (
      snapshot.createdAt &&
      snapshot.createdAt.getTime() >=
        firstSyncedAt.getTime() - NEW_ACCOUNT_LOOKBACK_MS
    ) {
      await save(
        `post:${snapshot.postId}`,
        "post_published",
        `New post on ${PLATFORM_LABEL[account.platform]}`,
        snapshot,
        snapshot.createdAt
      );
    }

    if (snapshot.reactionCount === null && snapshot.commentCount === null) {
      continue;
    }

    const stateId = `${prefix}:${snapshot.postId}`;
    const previous = await posts.findOne({ _id: stateId });
    const isNewSinceFirstSync = Boolean(
      snapshot.createdAt &&
        snapshot.createdAt.getTime() > firstSyncedAt.getTime()
    );
    // Unknown older post: record its counts silently instead of announcing them.
    const base = previous
      ? previous
      : isNewSinceFirstSync
        ? { reactionCount: 0, commentCount: 0 }
        : {
            reactionCount: snapshot.reactionCount ?? 0,
            commentCount: snapshot.commentCount ?? 0,
          };

    const reactionCount = snapshot.reactionCount ?? base.reactionCount;
    const commentCount = snapshot.commentCount ?? base.commentCount;

    if (reactionCount > base.reactionCount) {
      await save(
        `reactions:${snapshot.postId}:${reactionCount}`,
        "reaction",
        `${plural(
          reactionCount - base.reactionCount,
          account.platform === "instagram" ? "like" : "reaction"
        )} on your post`,
        snapshot,
        now
      );
    }
    if (options.trackComments && commentCount > base.commentCount) {
      await save(
        `comments:${snapshot.postId}:${commentCount}`,
        "comment",
        `${plural(commentCount - base.commentCount, "comment")} on your post`,
        snapshot,
        now
      );
    }

    // Saved after the events: if we stop halfway, the next check finds them again.
    await posts.updateOne(
      { _id: stateId },
      {
        $set: {
          workspaceId: account.workspaceId,
          reactionCount,
          commentCount,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  }

  return saved;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function fetchFacebookSnapshots(
  conn: SocialConnectionDoc
): Promise<PostSnapshot[]> {
  let token = decryptSecret(conn.encryptedAccessToken);
  try {
    const page = await metaGraphFetch<{ access_token?: string }>(
      `/${conn.externalAccountId}`,
      { host: "facebook", query: { fields: "access_token" }, accessToken: token }
    );
    if (page.access_token) token = page.access_token;
  } catch {
    // The saved token may already be the Page token.
  }

  const res = await metaGraphFetch<{
    data?: Array<{
      id: string;
      message?: string;
      story?: string;
      created_time?: string;
      reactions?: { summary?: { total_count?: number } };
    }>;
  }>(`/${conn.externalAccountId}/published_posts`, {
    host: "facebook",
    query: {
      fields:
        "id,message,story,created_time,reactions.summary(total_count).limit(0)",
      limit: META_POSTS_PER_ACCOUNT,
    },
    accessToken: token,
  });

  return (res.data ?? []).map((post) => ({
    postId: post.id,
    text: post.message || post.story || "",
    createdAt: parseDate(post.created_time),
    reactionCount: post.reactions?.summary?.total_count ?? null,
    commentCount: null,
  }));
}

async function fetchInstagramSnapshots(
  conn: SocialConnectionDoc
): Promise<PostSnapshot[]> {
  const host: MetaHost =
    conn.authMethod === "instagram_login" ? "instagram" : "facebook";
  const res = await metaGraphFetch<{
    data?: Array<{
      id: string;
      caption?: string;
      timestamp?: string;
      like_count?: number;
    }>;
  }>(`/${conn.externalAccountId}/media`, {
    host,
    query: {
      fields: "id,caption,timestamp,like_count",
      limit: META_POSTS_PER_ACCOUNT,
    },
    accessToken: decryptSecret(conn.encryptedAccessToken),
  });

  return (res.data ?? []).map((media) => ({
    postId: media.id,
    text: media.caption || "",
    createdAt: parseDate(media.timestamp),
    reactionCount: media.like_count ?? null,
    commentCount: null,
  }));
}

async function syncMeta(workspaceId: string): Promise<void> {
  const notices: Partial<Record<SyncedPlatform, string>> = {};
  try {
    const { socialConnections } = await getCollections();
    const connections = await socialConnections
      .find({ workspaceId: new ObjectId(workspaceId), status: "connected" })
      .toArray();
    if (connections.length === 0) return;

    for (const conn of connections) {
      try {
        const snapshots =
          conn.platform === "facebook"
            ? await fetchFacebookSnapshots(conn)
            : await fetchInstagramSnapshots(conn);
        await recordPostActivity(
          {
            workspaceId,
            platform: conn.platform,
            accountId: conn.externalAccountId,
            accountName: conn.accountName,
          },
          snapshots,
          // Comments come from the inbox, with the text, so they are not counted here.
          { trackComments: false }
        );
      } catch (err) {
        notices[conn.platform] = "Could not check posts and likes last time.";
        safeLog("warn", "notifications.meta_posts_failed", {
          workspaceId,
          platform: conn.platform,
          message: err instanceof Error ? err.message : "unknown",
        });
      }
    }

    // Existing inbox sync: saves new comments and messages, which the feed reads.
    const inbox = await syncWorkspaceInbox({ workspaceId });
    for (const warning of inbox.warnings) {
      const platform = warning.startsWith("Instagram")
        ? "instagram"
        : "facebook";
      notices[platform] ??=
        "Could not check all comments and messages last time.";
      safeLog("warn", "notifications.meta_inbox_warning", {
        workspaceId,
        message: warning,
      });
    }
  } catch (err) {
    notices.facebook ??= "The last check did not finish.";
    notices.instagram ??= "The last check did not finish.";
    safeLog("warn", "notifications.meta_failed", {
      workspaceId,
      message: err instanceof Error ? err.message : "unknown",
    });
  } finally {
    await finishSync(workspaceId, "meta", notices);
  }
}

async function hasLinkedInBudget(workspaceId: string): Promise<boolean> {
  const usage = await getPersistedUsageSnapshot(workspaceId, "community");
  return (
    usage.memberCallsToday < usage.memberDailyLimit * LINKEDIN_BUDGET_SHARE &&
    usage.appCallsToday < usage.appDailyLimit * LINKEDIN_BUDGET_SHARE
  );
}

const LINKEDIN_PAUSED =
  "Paused until tomorrow to protect the daily LinkedIn limit.";

async function syncLinkedIn(workspaceId: string): Promise<void> {
  const notices: Partial<Record<SyncedPlatform, string>> = {};
  try {
    const connection = await linkedInStore.getConnectionByWorkspace(
      workspaceId,
      "community"
    );
    if (!connection || connection.status !== "connected") return;

    const [pages, { accounts }] = await Promise.all([
      linkedInStore.getOrganizationPagesByWorkspace(workspaceId),
      getNotificationCollections(),
    ]);
    const keyOf = (organizationId: string) =>
      `${workspaceId}:linkedin:${organizationId}`;
    const states = await accounts
      .find({ _id: { $in: pages.map((p) => keyOf(p.organizationId)) } })
      .toArray();
    const lastSynced = new Map(
      states.map((s) => [s._id, s.lastSyncedAt.getTime()])
    );
    // Pages checked longest ago go first, so a small budget is shared fairly.
    const ordered = [...pages].sort(
      (a, b) =>
        (lastSynced.get(keyOf(a.organizationId)) ?? 0) -
        (lastSynced.get(keyOf(b.organizationId)) ?? 0)
    );

    for (const page of ordered) {
      if (!(await hasLinkedInBudget(workspaceId))) {
        notices.linkedin = LINKEDIN_PAUSED;
        break;
      }
      try {
        const { posts } = await listOrganizationPostsForClient({
          clientId: workspaceId,
          organizationId: page.organizationId,
          count: LINKEDIN_POSTS_PER_PAGE,
        });
        const snapshots: PostSnapshot[] = [];
        for (const post of posts) {
          if (post.lifecycleState !== "PUBLISHED") continue;
          // One call gives both the reaction and the comment count.
          const counts = await getPostSocialMetadataForClient({
            clientId: workspaceId,
            organizationId: page.organizationId,
            postUrn: post.postUrn,
          }).catch(() => null);
          if (!counts) {
            notices.linkedin = "Could not check every post last time.";
          }
          snapshots.push({
            postId: post.postUrn,
            text: post.text,
            createdAt: parseDate(post.createdAt),
            reactionCount: counts?.reactionCount ?? null,
            commentCount: counts?.commentCount ?? null,
          });
        }
        await recordPostActivity(
          {
            workspaceId,
            platform: "linkedin",
            accountId: page.organizationId,
            accountName: page.name,
          },
          snapshots,
          { trackComments: true }
        );
      } catch (err) {
        notices.linkedin = "Could not check every Page last time.";
        safeLog("warn", "notifications.linkedin_page_failed", {
          workspaceId,
          message: err instanceof Error ? err.message : "unknown",
        });
      }
    }
  } catch (err) {
    notices.linkedin = "The last check did not finish.";
    safeLog("warn", "notifications.linkedin_failed", {
      workspaceId,
      message: err instanceof Error ? err.message : "unknown",
    });
  } finally {
    await finishSync(workspaceId, "linkedin", notices);
  }
}

/**
 * Checks the connected platforms for new activity when a check is due. Safe to
 * call often: anything not due yet is skipped. `force` is the Refresh button.
 */
export async function syncNotifications(
  workspaceId: string,
  options: { force?: boolean } = {}
): Promise<{ checked: Array<"meta" | "linkedin"> }> {
  const metaGap =
    (options.force ? META_FORCED_SYNC_MINUTES : META_SYNC_MINUTES) * MINUTE_MS;
  const linkedInGap = options.force
    ? LINKEDIN_FORCED_SYNC_MINUTES * MINUTE_MS
    : linkedInSyncMs();

  const [metaDue, linkedInDue] = await Promise.all([
    claimSync(workspaceId, "meta", metaGap),
    claimSync(workspaceId, "linkedin", linkedInGap),
  ]);

  const checked: Array<"meta" | "linkedin"> = [];
  if (metaDue) checked.push("meta");
  if (linkedInDue) checked.push("linkedin");
  await Promise.all([
    metaDue ? syncMeta(workspaceId) : null,
    linkedInDue ? syncLinkedIn(workspaceId) : null,
  ]);
  return { checked };
}

/**
 * Shows a LinkedIn post in the bell right after it is published from AdStudioX,
 * without waiting for the next check. Never throws: the post is already live.
 */
export async function notifyLinkedInPostPublished(params: {
  workspaceId: string;
  organizationId: string;
  postUrn: string;
  text: string;
}): Promise<void> {
  try {
    const pages = await linkedInStore.getOrganizationPagesByWorkspace(
      params.workspaceId
    );
    const page = pages.find((p) => p.organizationId === params.organizationId);
    await saveNotificationEvent({
      _id: `${params.workspaceId}:linkedin:post:${params.postUrn}`,
      workspaceId: params.workspaceId,
      platform: "linkedin",
      kind: "post_published",
      title: "New post on LinkedIn",
      detail: preview(params.text),
      accountId: params.organizationId,
      accountName: page?.name ?? "LinkedIn Page",
      postId: params.postUrn,
      occurredAt: new Date(),
    });
  } catch (err) {
    safeLog("warn", "notifications.linkedin_publish_failed", {
      workspaceId: params.workspaceId,
      message: err instanceof Error ? err.message : "unknown",
    });
  }
}
