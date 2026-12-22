import { ObjectId } from "mongodb";
import { getCollections, SocialConnectionDoc, SocialPlatform } from "@/Backend/DB/models";
import { MetaApiError, metaGraphFetch, MetaHost } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";

export interface AnalyticsMediaChild {
  id: string;
  mediaType: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}

export interface InstagramPostMetrics {
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  totalInteractions: number | null;
  engagementRate: number | null;
  metricsNote?: string;
}

export interface InstagramMediaPost {
  id: string;
  caption: string;
  mediaType: string;
  mediaProductType: string;
  formatLabel: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  permalink?: string;
  timestamp: string;
  children: AnalyticsMediaChild[];
  metrics: InstagramPostMetrics;
}

export interface InstagramDashboardPayload {
  account: {
    connectionId: string;
    externalAccountId: string;
    accountName: string;
    username?: string;
    linkedPageName?: string;
    status: string;
  };
  overview: {
    totalPosts: number | null;
    totalFollowers: number | null;
    totalFollowing: number | null;
    biography?: string;
    website?: string;
    profilePictureUrl?: string;
  };
  posts: InstagramMediaPost[];
  paging: {
    nextCursor: string | null;
  };
  lastUpdated: string;
  permissionNotice?: string;
}

export interface FacebookPostMetrics {
  views: number | null;
  reach: number | null;
  impressions: number | null;
  likesAndReactions: number | null;
  comments: number | null;
  shares: number | null;
  clicks: number | null;
  totalEngagement: number | null;
  engagementRate: number | null;
  metricsNote?: string;
}

export interface FacebookPagePost {
  id: string;
  message: string;
  story?: string;
  formatType: "image" | "video" | "reel" | "album" | "link" | "status";
  formatLabel: string;
  mediaUrl?: string;
  videoUrl?: string;
  permalinkUrl?: string;
  createdTime: string;
  children: AnalyticsMediaChild[];
  metrics: FacebookPostMetrics;
}

export interface FacebookDashboardPayload {
  account: {
    connectionId: string;
    externalAccountId: string;
    accountName: string;
    category?: string;
    status: string;
  };
  overview: {
    totalFollowers: number | null;
    totalLikes: number | null;
    totalPublishedPosts: number | null;
    about?: string;
    link?: string;
    pictureUrl?: string;
    verificationStatus?: string;
  };
  posts: FacebookPagePost[];
  paging: {
    nextCursor: string | null;
  };
  lastUpdated: string;
  permissionNotice?: string;
}

async function requireWorkspaceSocialConnection(
  workspaceId: string,
  connectionId: string,
  platform: SocialPlatform
): Promise<SocialConnectionDoc> {
  if (!ObjectId.isValid(connectionId)) {
    throw new Error("Invalid social connection identifier.");
  }
  const { socialConnections } = await getCollections();
  const conn = await socialConnections.findOne({
    _id: new ObjectId(connectionId),
    workspaceId: new ObjectId(workspaceId),
    platform,
    status: { $ne: "disconnected" },
  });
  if (!conn) {
    throw new Error(
      `Connected ${platform === "facebook" ? "Facebook Page" : "Instagram account"} not found for this workspace.`
    );
  }
  return conn;
}

function parseInsightValues(
  res: {
    data?: Array<{
      name?: string;
      values?: Array<{ value?: number | Record<string, number> }>;
    }>;
  } | null
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const metric of res?.data || []) {
    if (!metric.name) continue;
    const rawVal = metric.values?.[0]?.value;
    if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
      out[metric.name] = rawVal;
    } else if (rawVal && typeof rawVal === "object") {
      const sum = Object.values(rawVal).reduce(
        (acc, v) => acc + (typeof v === "number" ? v : 0),
        0
      );
      out[metric.name] = sum;
    }
  }
  return out;
}

function computeEngagementRate(
  numerator: number | null,
  denominator: number | null
): number | null {
  if (numerator === null || denominator === null || denominator <= 0) {
    return null;
  }
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function formatIgProductLabel(mediaType: string, productType: string): string {
  if (productType === "REELS") return "Reel";
  if (mediaType === "VIDEO") return "Video";
  if (mediaType === "CAROUSEL_ALBUM") return "Carousel";
  return "Image";
}

interface RawIgMediaItem {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
  children?: {
    data?: Array<{
      id?: string;
      media_type?: string;
      media_url?: string;
      thumbnail_url?: string;
    }>;
  };
}

async function fetchSingleInstagramMediaInsights(
  item: RawIgMediaItem,
  host: MetaHost,
  accessToken: string
): Promise<{ metrics: InstagramPostMetrics; permissionIssue?: string }> {
  const mediaType = item.media_type || "IMAGE";
  const productType = item.media_product_type || "";
  const baseLikes =
    typeof item.like_count === "number" ? item.like_count : null;
  const baseComments =
    typeof item.comments_count === "number" ? item.comments_count : null;

  const metricCandidates = [
    "views,reach,likes,comments,shares,saved,total_interactions",
    "views,reach,saved,total_interactions",
    "reach,saved,shares",
  ];
  if (productType === "REELS" || mediaType === "VIDEO") {
    metricCandidates.push("plays,reach,likes,comments,shares,saved");
  }

  let parsed: Record<string, number> = {};
  let permissionIssue: string | undefined;
  let metricsNote: string | undefined;

  for (const metricList of metricCandidates) {
    try {
      const res = await metaGraphFetch<{
        data?: Array<{
          name?: string;
          values?: Array<{ value?: number | Record<string, number> }>;
        }>;
      }>(`/${item.id}/insights`, {
        host,
        method: "GET",
        query: { metric: metricList },
        accessToken,
      });
      parsed = parseInsightValues(res);
      break;
    } catch (err) {
      if (err instanceof MetaApiError) {
        if (err.isPermissionError || err.isAuthError) {
          permissionIssue = err.message;
          metricsNote = "Insights require instagram_manage_insights permission.";
          break;
        }
        // Code 100 or metric unsupported for specific older post/media type: retry narrower set
        continue;
      }
      break;
    }
  }

  const views =
    typeof parsed.views === "number"
      ? parsed.views
      : typeof parsed.plays === "number"
      ? parsed.plays
      : null;
  const reach = typeof parsed.reach === "number" ? parsed.reach : null;
  const likes =
    typeof parsed.likes === "number" ? parsed.likes : baseLikes;
  const comments =
    typeof parsed.comments === "number" ? parsed.comments : baseComments;
  const shares = typeof parsed.shares === "number" ? parsed.shares : null;
  const saves = typeof parsed.saved === "number" ? parsed.saved : null;

  const fallbackSum =
    likes !== null || comments !== null || shares !== null || saves !== null
      ? (likes ?? 0) + (comments ?? 0) + (shares ?? 0) + (saves ?? 0)
      : null;

  const totalInteractions =
    typeof parsed.total_interactions === "number"
      ? parsed.total_interactions
      : fallbackSum;

  const engagementRate = computeEngagementRate(
    totalInteractions,
    reach ?? views
  );

  return {
    metrics: {
      views,
      reach,
      likes,
      comments,
      shares,
      saves,
      totalInteractions,
      engagementRate,
      metricsNote,
    },
    permissionIssue,
  };
}

function mapRawIgMedia(
  item: RawIgMediaItem,
  metrics: InstagramPostMetrics
): InstagramMediaPost {
  const mediaType = item.media_type || "IMAGE";
  const productType = item.media_product_type || "";
  return {
    id: item.id,
    caption: item.caption || "",
    mediaType,
    mediaProductType: productType,
    formatLabel: formatIgProductLabel(mediaType, productType),
    mediaUrl: item.media_url,
    thumbnailUrl: item.thumbnail_url || item.media_url,
    permalink: item.permalink,
    timestamp: item.timestamp || new Date().toISOString(),
    children: (item.children?.data || []).map((c, idx) => ({
      id: c.id || `${item.id}_${idx}`,
      mediaType: c.media_type || "IMAGE",
      mediaUrl: c.media_url,
      thumbnailUrl: c.thumbnail_url || c.media_url,
    })),
    metrics,
  };
}

/**
 * Fetches live profile overview, paginated media (images, videos, carousels, Reels),
 * and post-level Insights from Meta Graph API v27.0 for a connected Instagram account
 * strictly scoped to the workspace.
 */
export async function fetchInstagramAccountAnalytics(params: {
  workspaceId: string;
  connectionId: string;
  cursor?: string;
  mediaId?: string;
}): Promise<
  | InstagramDashboardPayload
  | { post: InstagramMediaPost; lastUpdated: string }
> {
  const conn = await requireWorkspaceSocialConnection(
    params.workspaceId,
    params.connectionId,
    "instagram"
  );
  const accessToken = decryptSecret(conn.encryptedAccessToken);
  const host: MetaHost =
    conn.authMethod === "instagram_login" ? "instagram" : "facebook";
  const lastUpdated = new Date().toISOString();
  const mediaFields =
    "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,children{id,media_type,media_url,thumbnail_url}";

  if (params.mediaId) {
    const item = await metaGraphFetch<RawIgMediaItem>(`/${params.mediaId}`, {
      host,
      method: "GET",
      query: { fields: mediaFields },
      accessToken,
    });
    const { metrics } = await fetchSingleInstagramMediaInsights(
      item,
      host,
      accessToken
    );
    return {
      post: mapRawIgMedia(item, metrics),
      lastUpdated,
    };
  }

  let profile: {
    id?: string;
    username?: string;
    name?: string;
    biography?: string;
    profile_picture_url?: string;
    followers_count?: number;
    follows_count?: number;
    media_count?: number;
    website?: string;
  } = {};

  try {
    profile = await metaGraphFetch(`/${conn.externalAccountId}`, {
      host,
      method: "GET",
      query: {
        fields:
          "id,username,name,biography,profile_picture_url,followers_count,follows_count,media_count,website",
      },
      accessToken,
    });
  } catch (err) {
    if (
      err instanceof MetaApiError &&
      !err.isAuthError &&
      !err.isPermissionError
    ) {
      profile = await metaGraphFetch(`/${conn.externalAccountId}`, {
        host,
        method: "GET",
        query: {
          fields:
            "id,username,name,profile_picture_url,followers_count,follows_count,media_count",
        },
        accessToken,
      });
    } else {
      throw err;
    }
  }

  const mediaRes = await metaGraphFetch<{
    data?: RawIgMediaItem[];
    paging?: { cursors?: { after?: string }; next?: string };
  }>(`/${conn.externalAccountId}/media`, {
    host,
    method: "GET",
    query: {
      fields: mediaFields,
      limit: 12,
      ...(params.cursor ? { after: params.cursor } : {}),
    },
    accessToken,
  });

  const rawItems = mediaRes.data || [];
  let permissionNotice: string | undefined;

  const posts = await Promise.all(
    rawItems.map(async (item) => {
      const { metrics, permissionIssue } =
        await fetchSingleInstagramMediaInsights(item, host, accessToken);
      if (permissionIssue && !permissionNotice) {
        permissionNotice =
          "Post insights are restricted by current Meta permissions (instagram_manage_insights). Likes and comments counts remain visible.";
      }
      return mapRawIgMedia(item, metrics);
    })
  );

  const { socialConnections } = await getCollections();
  await socialConnections.updateOne(
    { _id: conn._id },
    {
      $set: {
        accountName: profile.name || profile.username || conn.accountName,
        username: profile.username || conn.username,
        pictureUrl: profile.profile_picture_url || conn.pictureUrl,
        lastVerifiedAt: new Date(),
        lastError: null,
        status: "connected",
        updatedAt: new Date(),
      },
    }
  );

  return {
    account: {
      connectionId: conn._id!.toHexString(),
      externalAccountId: conn.externalAccountId,
      accountName: profile.name || profile.username || conn.accountName,
      username: profile.username || conn.username,
      linkedPageName: conn.linkedPageName,
      status: conn.status,
    },
    overview: {
      totalPosts:
        typeof profile.media_count === "number" ? profile.media_count : null,
      totalFollowers:
        typeof profile.followers_count === "number"
          ? profile.followers_count
          : null,
      totalFollowing:
        typeof profile.follows_count === "number"
          ? profile.follows_count
          : null,
      biography: profile.biography,
      website: profile.website,
      profilePictureUrl: profile.profile_picture_url || conn.pictureUrl,
    },
    posts,
    paging: {
      nextCursor: mediaRes.paging?.next
        ? mediaRes.paging?.cursors?.after || null
        : null,
    },
    lastUpdated,
    permissionNotice,
  };
}

interface RawFbAttachmentNode {
  media_type?: string;
  type?: string;
  url?: string;
  title?: string;
  media?: {
    image?: { src?: string };
    source?: string;
  };
  subattachments?: {
    data?: Array<{
      media_type?: string;
      url?: string;
      media?: {
        image?: { src?: string };
        source?: string;
      };
    }>;
  };
}

interface RawFbPostItem {
  id: string;
  message?: string;
  story?: string;
  created_time?: string;
  permalink_url?: string;
  full_picture?: string;
  status_type?: string;
  shares?: { count?: number };
  attachments?: { data?: RawFbAttachmentNode[] };
  reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } };
}

async function resolveEffectivePageAccessToken(
  conn: SocialConnectionDoc
): Promise<string> {
  const storedToken = decryptSecret(conn.encryptedAccessToken);
  const candidateTokens = [storedToken];
  if (conn.encryptedUserToken) {
    const userToken = decryptSecret(conn.encryptedUserToken);
    if (userToken && userToken !== storedToken) {
      candidateTokens.push(userToken);
    }
  }

  for (const tok of candidateTokens) {
    try {
      const pageRes = await metaGraphFetch<{ access_token?: string }>(
        `/${conn.externalAccountId}`,
        {
          host: "facebook",
          method: "GET",
          query: { fields: "access_token" },
          accessToken: tok,
        }
      );
      if (pageRes.access_token) {
        return pageRes.access_token;
      }
    } catch {
      // Fallback to stored token cleanly
    }

    try {
      const accountsRes = await metaGraphFetch<{
        data?: Array<{ id: string; access_token?: string }>;
      }>("/me/accounts", {
        host: "facebook",
        method: "GET",
        query: { fields: "id,access_token", limit: 100 },
        accessToken: tok,
      });
      const matched = (accountsRes.data || []).find(
        (p) => p.id === conn.externalAccountId && p.access_token
      );
      if (matched?.access_token) {
        return matched.access_token;
      }
    } catch {
      // Fallback cleanly
    }
  }
  return storedToken;
}

function classifyFacebookPostFormat(
  item: RawFbPostItem
): {
  formatType: FacebookPagePost["formatType"];
  formatLabel: string;
  mediaUrl?: string;
  videoUrl?: string;
  children: AnalyticsMediaChild[];
} {
  const att = item.attachments?.data?.[0];
  const attType = (att?.media_type || att?.type || "").toLowerCase();
  const statusType = (item.status_type || "").toLowerCase();

  const children: AnalyticsMediaChild[] = (
    att?.subattachments?.data || []
  ).map((sub, idx) => ({
    id: `${item.id}_sub_${idx}`,
    mediaType: (sub.media_type || "photo").toUpperCase(),
    mediaUrl: sub.media?.source || sub.media?.image?.src || sub.url,
    thumbnailUrl: sub.media?.image?.src || sub.url,
  }));

  const mediaUrl =
    att?.media?.image?.src || item.full_picture || children[0]?.thumbnailUrl;
  const videoUrl = att?.media?.source;

  if (
    attType.includes("reel") ||
    (item.permalink_url && item.permalink_url.includes("/reel/"))
  ) {
    return {
      formatType: "reel",
      formatLabel: "Reel",
      mediaUrl,
      videoUrl,
      children,
    };
  }
  if (attType === "video" || statusType === "added_video" || videoUrl) {
    return {
      formatType: "video",
      formatLabel: "Video",
      mediaUrl,
      videoUrl,
      children,
    };
  }
  if (attType === "album" || children.length > 1) {
    return {
      formatType: "album",
      formatLabel: "Album",
      mediaUrl,
      children,
    };
  }
  if (attType === "photo" || statusType === "added_photos" || item.full_picture) {
    return {
      formatType: "image",
      formatLabel: "Photo",
      mediaUrl,
      children,
    };
  }
  if (attType === "link" || statusType === "shared_story") {
    return {
      formatType: "link",
      formatLabel: "Link",
      mediaUrl,
      children,
    };
  }
  return {
    formatType: "status",
    formatLabel: "Post",
    mediaUrl,
    children,
  };
}

async function fetchSingleFacebookPostInsights(
  item: RawFbPostItem,
  formatType: FacebookPagePost["formatType"],
  accessToken: string
): Promise<{ metrics: FacebookPostMetrics; permissionIssue?: string }> {
  const likesAndReactions =
    typeof item.reactions?.summary?.total_count === "number"
      ? item.reactions.summary.total_count
      : null;
  const comments =
    typeof item.comments?.summary?.total_count === "number"
      ? item.comments.summary.total_count
      : null;
  const shares = typeof item.shares?.count === "number" ? item.shares.count : 0;

  // Graph API v27.0 post insights: probe modern post_media_view & legacy impressions/reach
  const metricGroups = [
    ["post_media_view", "post_clicks"],
    ["post_impressions", "post_impressions_unique", "post_clicks"],
  ];
  if (formatType === "video" || formatType === "reel") {
    metricGroups.push(["post_video_views"]);
  }

  const collected: Record<string, number> = {};
  let permissionIssue: string | undefined;

  for (const metricsToTry of metricGroups) {
    try {
      const res = await metaGraphFetch<{
        data?: Array<{
          name?: string;
          values?: Array<{ value?: number | Record<string, number> }>;
        }>;
      }>(`/${item.id}/insights`, {
        host: "facebook",
        method: "GET",
        query: { metric: metricsToTry.join(",") },
        accessToken,
      });
      Object.assign(collected, parseInsightValues(res));
    } catch (err) {
      if (err instanceof MetaApiError) {
        if (err.isPermissionError || err.isAuthError) {
          permissionIssue = err.message;
          break;
        }
        // Individual metric probe if bundle fails with deprecated/unsupported #100
        for (const singleMetric of metricsToTry) {
          try {
            const singleRes = await metaGraphFetch<{
              data?: Array<{
                name?: string;
                values?: Array<{ value?: number | Record<string, number> }>;
              }>;
            }>(`/${item.id}/insights`, {
              host: "facebook",
              method: "GET",
              query: { metric: singleMetric },
              accessToken,
            });
            Object.assign(collected, parseInsightValues(singleRes));
          } catch {
            // Metric deprecated or unavailable for this post type
          }
        }
      }
    }
  }

  const views =
    typeof collected.post_media_view === "number"
      ? collected.post_media_view
      : typeof collected.post_video_views === "number"
      ? collected.post_video_views
      : null;
  const reach =
    typeof collected.post_impressions_unique === "number"
      ? collected.post_impressions_unique
      : null;
  const impressions =
    typeof collected.post_impressions === "number"
      ? collected.post_impressions
      : views;
  const clicks =
    typeof collected.post_clicks === "number" ? collected.post_clicks : null;

  const totalEngagement =
    likesAndReactions !== null || comments !== null
      ? (likesAndReactions ?? 0) + (comments ?? 0) + shares
      : shares > 0
      ? shares
      : null;

  const engagementRate = computeEngagementRate(
    totalEngagement,
    reach ?? views ?? impressions
  );

  return {
    metrics: {
      views,
      reach,
      impressions,
      likesAndReactions,
      comments,
      shares,
      clicks,
      totalEngagement,
      engagementRate,
      metricsNote: permissionIssue
        ? "Insights require read_insights / pages_read_engagement permissions."
        : undefined,
    },
    permissionIssue,
  };
}

function mapRawFbPost(
  item: RawFbPostItem,
  classified: ReturnType<typeof classifyFacebookPostFormat>,
  metrics: FacebookPostMetrics
): FacebookPagePost {
  return {
    id: item.id,
    message: item.message || item.story || "",
    story: item.story,
    formatType: classified.formatType,
    formatLabel: classified.formatLabel,
    mediaUrl: classified.mediaUrl,
    videoUrl: classified.videoUrl,
    permalinkUrl: item.permalink_url,
    createdTime: item.created_time || new Date().toISOString(),
    children: classified.children,
    metrics,
  };
}

/**
 * Fetches live Page overview (followers, likes, total published posts), paginated posts/Reels,
 * and post-level Insights from Meta Graph API v27.0 for a workspace's connected Facebook Page.
 */
export async function fetchFacebookPageAnalytics(params: {
  workspaceId: string;
  connectionId: string;
  cursor?: string;
  postId?: string;
}): Promise<
  | FacebookDashboardPayload
  | { post: FacebookPagePost; lastUpdated: string }
> {
  const conn = await requireWorkspaceSocialConnection(
    params.workspaceId,
    params.connectionId,
    "facebook"
  );
  const accessToken = await resolveEffectivePageAccessToken(conn);
  const lastUpdated = new Date().toISOString();

  const postFieldsPrimary =
    "id,message,story,created_time,permalink_url,full_picture,status_type,shares,attachments{media_type,type,url,title,subattachments{media_type,url,media{image{src},source}},media{image{src},source}},reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)";
  const postFieldsNoComments =
    "id,message,story,created_time,permalink_url,full_picture,status_type,shares,attachments{media_type,type,url,title,subattachments{media_type,url,media{image{src},source}},media{image{src},source}},reactions.summary(total_count).limit(0)";
  const postFieldsMediaOnly =
    "id,message,story,created_time,permalink_url,full_picture,status_type,attachments{media_type,type,url,title,media{image{src},source}}";
  const postFieldsMinimal =
    "id,message,created_time,permalink_url,full_picture";

  const fbFieldTiers = [
    postFieldsPrimary,
    postFieldsNoComments,
    postFieldsMediaOnly,
    postFieldsMinimal,
  ];

  if (params.postId) {
    let postItem: RawFbPostItem | null = null;
    let lastSingleErr: unknown = null;
    for (const fields of fbFieldTiers) {
      try {
        postItem = await metaGraphFetch<RawFbPostItem>(`/${params.postId}`, {
          host: "facebook",
          method: "GET",
          query: { fields },
          accessToken,
        });
        break;
      } catch (err) {
        if (err instanceof MetaApiError && err.isAuthError) throw err;
        lastSingleErr = err;
      }
    }
    if (!postItem) {
      throw lastSingleErr instanceof Error
        ? lastSingleErr
        : new Error("Failed to fetch Facebook post.");
    }
    const classified = classifyFacebookPostFormat(postItem);
    const { metrics } = await fetchSingleFacebookPostInsights(
      postItem,
      classified.formatType,
      accessToken
    );
    return {
      post: mapRawFbPost(postItem, classified, metrics),
      lastUpdated,
    };
  }

  let permissionNotice: string | undefined;

  let pageInfo: {
    id?: string;
    name?: string;
    category?: string;
    about?: string;
    fan_count?: number;
    followers_count?: number;
    link?: string;
    picture?: { data?: { url?: string } };
    verification_status?: string;
  } = {};

  try {
    pageInfo = await metaGraphFetch(`/${conn.externalAccountId}`, {
      host: "facebook",
      method: "GET",
      query: {
        fields:
          "id,name,category,about,fan_count,followers_count,link,picture{url},verification_status",
      },
      accessToken,
    });
  } catch (err) {
    if (err instanceof MetaApiError && err.isAuthError) {
      throw err;
    }
    try {
      pageInfo = await metaGraphFetch(`/${conn.externalAccountId}`, {
        host: "facebook",
        method: "GET",
        query: {
          fields: "id,name,category,fan_count,followers_count,picture{url}",
        },
        accessToken,
      });
    } catch (innerErr) {
      if (innerErr instanceof MetaApiError && innerErr.isAuthError) {
        throw innerErr;
      }
      pageInfo = await metaGraphFetch<typeof pageInfo>(`/${conn.externalAccountId}`, {
        host: "facebook",
        method: "GET",
        query: { fields: "id,name,category,picture{url}" },
        accessToken,
      }).catch(() => ({
        id: conn.externalAccountId,
        name: conn.accountName,
        category: conn.category,
      }));
      if (
        innerErr instanceof MetaApiError &&
        (innerErr.isPermissionError || innerErr.code === 10)
      ) {
        permissionNotice =
          "Page follower/like insights and historical posts require 'pages_read_user_content' and 'pages_read_engagement' permissions in Meta for Developers → Facebook Login for Business → Configurations. Add them there, then reconnect via Switch Account on Account & Setup.";
      }
    }
  }

  // Fetch total published posts count when available
  let totalPublishedPosts: number | null = null;
  try {
    const countRes = await metaGraphFetch<{
      summary?: { total_count?: number };
    }>(`/${conn.externalAccountId}/published_posts`, {
      host: "facebook",
      method: "GET",
      query: { summary: "true", limit: 1 },
      accessToken,
    });
    if (typeof countRes.summary?.total_count === "number") {
      totalPublishedPosts = countRes.summary.total_count;
    }
  } catch {
    totalPublishedPosts = null;
  }

  let postsRes: {
    data?: RawFbPostItem[];
    paging?: { cursors?: { after?: string }; next?: string };
  } = { data: [] };

  let fetchedPostsSuccess = false;
  let lastPostsError: unknown = null;

  const queryAttempts: Array<{ edge: "published_posts" | "posts"; fields: string }> = [
    ...fbFieldTiers.map((fields) => ({
      edge: "published_posts" as const,
      fields,
    })),
    { edge: "posts" as const, fields: postFieldsNoComments },
    { edge: "posts" as const, fields: postFieldsMinimal },
  ];

  for (const attempt of queryAttempts) {
    try {
      postsRes = await metaGraphFetch(
        `/${conn.externalAccountId}/${attempt.edge}`,
        {
          host: "facebook",
          method: "GET",
          query: {
            fields: attempt.fields,
            limit: 12,
            ...(params.cursor ? { after: params.cursor } : {}),
          },
          accessToken,
        }
      );
      fetchedPostsSuccess = true;
      if (attempt.fields !== postFieldsPrimary && !permissionNotice) {
        permissionNotice =
          "Loaded Facebook Page posts with current app permissions (comment thread previews require 'pages_read_user_content').";
      }
      break;
    } catch (err) {
      if (err instanceof MetaApiError && err.isAuthError) {
        throw err;
      }
      lastPostsError = err;
      safeLog("warn", "meta.fb.posts_tier_fallback", {
        workspaceId: params.workspaceId,
        edge: attempt.edge,
        message: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  if (!fetchedPostsSuccess) {
    if (
      lastPostsError instanceof MetaApiError &&
      (lastPostsError.isPermissionError || lastPostsError.code === 10)
    ) {
      permissionNotice =
        "Meta Graph API requires a Page Access Token or the 'pages_read_user_content' permission to read Facebook Page posts. Check Meta App permissions & reconnect via Accounts.";
      postsRes = { data: [] };
    } else if (lastPostsError) {
      throw lastPostsError;
    }
  }

  const rawPosts = postsRes.data || [];

  const posts = await Promise.all(
    rawPosts.map(async (item) => {
      const classified = classifyFacebookPostFormat(item);
      const { metrics, permissionIssue } = await fetchSingleFacebookPostInsights(
        item,
        classified.formatType,
        accessToken
      );
      if (permissionIssue && !permissionNotice) {
        permissionNotice =
          "Detailed views, reach, and impressions require read_insights / pages_read_engagement permissions. Reactions, comments, and shares remain visible.";
      }
      return mapRawFbPost(item, classified, metrics);
    })
  );

  const { socialConnections } = await getCollections();
  await socialConnections.updateOne(
    { _id: conn._id },
    {
      $set: {
        accountName: pageInfo.name || conn.accountName,
        category: pageInfo.category || conn.category,
        pictureUrl: pageInfo.picture?.data?.url || conn.pictureUrl,
        lastVerifiedAt: new Date(),
        lastError: null,
        status: "connected",
        updatedAt: new Date(),
      },
    }
  );

  return {
    account: {
      connectionId: conn._id!.toHexString(),
      externalAccountId: conn.externalAccountId,
      accountName: pageInfo.name || conn.accountName,
      category: pageInfo.category || conn.category,
      status: conn.status,
    },
    overview: {
      totalFollowers:
        typeof pageInfo.followers_count === "number"
          ? pageInfo.followers_count
          : null,
      totalLikes:
        typeof pageInfo.fan_count === "number" ? pageInfo.fan_count : null,
      totalPublishedPosts,
      about: pageInfo.about,
      link: pageInfo.link,
      pictureUrl: pageInfo.picture?.data?.url || conn.pictureUrl,
      verificationStatus: pageInfo.verification_status,
    },
    posts,
    paging: {
      nextCursor: postsRes.paging?.next
        ? postsRes.paging?.cursors?.after || null
        : null,
    },
    lastUpdated,
    permissionNotice,
  };
}

/**
 * Updates the caption/message of an existing Facebook Page post via Graph API v27.0.
 */
export async function updateFacebookPagePost(params: {
  workspaceId: string;
  connectionId: string;
  postId: string;
  message: string;
}): Promise<{ postId: string; message: string; updatedAt: string }> {
  const trimmed = params.message.trim();
  if (!trimmed) {
    throw new Error("Post caption cannot be empty.");
  }
  const conn = await requireWorkspaceSocialConnection(
    params.workspaceId,
    params.connectionId,
    "facebook"
  );
  const accessToken = await resolveEffectivePageAccessToken(conn);

  await metaGraphFetch<{ success?: boolean }>(`/${params.postId}`, {
    host: "facebook",
    method: "POST",
    body: new URLSearchParams({ message: trimmed }),
    accessToken,
  });

  return {
    postId: params.postId,
    message: trimmed,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Deletes a Facebook Page post via Meta Graph API v27.0.
 */
export async function deleteFacebookPagePost(params: {
  workspaceId: string;
  connectionId: string;
  postId: string;
}): Promise<{ deletedId: string }> {
  const conn = await requireWorkspaceSocialConnection(
    params.workspaceId,
    params.connectionId,
    "facebook"
  );
  const accessToken = await resolveEffectivePageAccessToken(conn);

  await metaGraphFetch<{ success?: boolean }>(`/${params.postId}`, {
    host: "facebook",
    method: "DELETE",
    accessToken,
  });

  return { deletedId: params.postId };
}

/**
 * Deletes an Instagram media post/Reel via Meta Graph API v27.0 Media Deleting API.
 */
export async function deleteInstagramMedia(params: {
  workspaceId: string;
  connectionId: string;
  mediaId: string;
}): Promise<{ deletedId: string }> {
  const conn = await requireWorkspaceSocialConnection(
    params.workspaceId,
    params.connectionId,
    "instagram"
  );
  const accessToken = decryptSecret(conn.encryptedAccessToken);
  const host: MetaHost =
    conn.authMethod === "instagram_login" ? "instagram" : "facebook";

  const tokensToTry: string[] = [accessToken];
  if (conn.encryptedUserToken) {
    const userTok = decryptSecret(conn.encryptedUserToken);
    if (userTok && !tokensToTry.includes(userTok)) {
      tokensToTry.push(userTok);
    }
  }

  // Also try linked Facebook Page Access Token if stored token was a user/BISU token
  if (host === "facebook") {
    try {
      const { socialConnections } = await getCollections();
      const pageConn = conn.linkedPageId
        ? await socialConnections.findOne({
            workspaceId: conn.workspaceId,
            platform: "facebook",
            externalAccountId: conn.linkedPageId,
            status: "connected",
          })
        : await socialConnections.findOne({
            workspaceId: conn.workspaceId,
            platform: "facebook",
            status: "connected",
          });
      if (pageConn) {
        const pageTok = await resolveEffectivePageAccessToken(pageConn);
        if (pageTok && !tokensToTry.includes(pageTok)) {
          tokensToTry.push(pageTok);
        }
      }
    } catch {
      // Optional Page fallback non-fatal
    }
  }

  let lastErr: unknown = null;
  for (const tok of tokensToTry) {
    try {
      await metaGraphFetch<{ success?: boolean }>(`/${params.mediaId}`, {
        host,
        method: "DELETE",
        accessToken: tok,
      });
      return { deletedId: params.mediaId };
    } catch (err) {
      lastErr = err;
      if (err instanceof MetaApiError && (err.isPermissionError || err.isAuthError)) {
        continue;
      }
      throw err;
    }
  }

  if (lastErr instanceof MetaApiError && lastErr.isPermissionError) {
    throw new Error(
      `Meta rejected deleting this Instagram post (${lastErr.message}). Deleting Instagram media via API requires the "instagram_manage_contents" permission (plus Admin/Developer/Tester role while App is in Development mode). Enable "instagram_manage_contents" in Meta for Developers → Facebook Login for Business → Configurations, then use Switch Account on Meta Integration to refresh permissions.`
    );
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("Failed to delete Instagram media post.");
}

