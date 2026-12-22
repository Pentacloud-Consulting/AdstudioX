import {
  MetaApiError,
  metaGraphFetch,
  type MetaHost,
} from "@/Backend/Meta/graphClient";
import {
  CampaignAnalysisServiceError,
  type FetchedCommentItem,
  type FetchedPostItem,
  type FetcherResult,
} from "../analysis.types";

const MAX_POSTS = 50;
const MAX_COMMENTS_PER_POST = 200;
const MAX_COMMENTS_TOTAL = 1000;
const CONCURRENCY = 5;
const DEFAULT_TIME_BUDGET_MS = 25_000;

export type GraphFetchFn = typeof metaGraphFetch;

interface RawIgMediaNode {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

interface RawIgMediaListResponse {
  data?: RawIgMediaNode[];
  paging?: {
    next?: string;
  };
}

interface RawIgInsightsResponse {
  data?: Array<{
    name?: string;
    values?: Array<{ value?: number | Record<string, number> }>;
  }>;
}

interface RawIgCommentsResponse {
  data?: Array<{
    id?: string;
    text?: string;
    timestamp?: string;
  }>;
  paging?: {
    next?: string;
  };
}

export function mapMetaErrorToCampaignError(
  err: unknown,
  fallbackContext: string
): CampaignAnalysisServiceError {
  if (err instanceof CampaignAnalysisServiceError) return err;
  if (err instanceof MetaApiError) {
    if (err.isAuthError) {
      return new CampaignAnalysisServiceError(
        "token_expired",
        "Your Meta access token has expired. Please reconnect your account in Social Integrations.",
        401
      );
    }
    if (err.isPermissionError) {
      return new CampaignAnalysisServiceError(
        "missing_permission",
        err.message ||
          `Missing Meta permission while loading ${fallbackContext}. Ensure instagram_manage_insights and instagram_manage_comments are granted.`,
        403
      );
    }
    if (err.isRateLimit) {
      return new CampaignAnalysisServiceError(
        "rate_limited",
        "Meta Graph API rate limit reached. Please wait a few minutes and try again.",
        429
      );
    }
  }
  if (
    err instanceof Error &&
    (err.name === "AbortError" || err.message.toLowerCase().includes("timeout"))
  ) {
    return new CampaignAnalysisServiceError(
      "timeout",
      `Timed out while fetching ${fallbackContext} from Meta.`,
      504
    );
  }
  return new CampaignAnalysisServiceError(
    "timeout",
    err instanceof Error ? err.message : `Failed to fetch ${fallbackContext}.`,
    502
  );
}

function parseInsightsMap(res: RawIgInsightsResponse): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of res.data ?? []) {
    if (!item.name) continue;
    const val = item.values?.[0]?.value;
    if (typeof val === "number" && Number.isFinite(val)) {
      out[item.name] = val;
    }
  }
  return out;
}

async function fetchIgMediaInsights(
  media: RawIgMediaNode,
  host: MetaHost,
  accessToken: string,
  graphFetch: GraphFetchFn
): Promise<{
  reach: number | null;
  views: number | null;
  shares: number | null;
  saves: number | null;
}> {
  // Graph API v27.0 supported IG media metrics (views replaces deprecated impressions/video_views)
  const metricSets = [
    "views,reach,saved,shares,total_interactions",
    "views,reach,saved",
    "reach,saved",
  ];

  let parsed: Record<string, number> = {};
  for (const metric of metricSets) {
    try {
      const res = await graphFetch<RawIgInsightsResponse>(
        `/${media.id}/insights`,
        {
          host,
          method: "GET",
          query: { metric },
          accessToken,
          timeoutMs: 8000,
        }
      );
      parsed = parseInsightsMap(res);
      break;
    } catch (err) {
      if (
        err instanceof MetaApiError &&
        (err.isAuthError || err.isPermissionError || err.isRateLimit)
      ) {
        // If insights permission is missing, propagate only if auth/rate-limit;
        // if insights are unavailable on a specific media item, keep null values.
        if (err.isAuthError || err.isRateLimit) {
          throw mapMetaErrorToCampaignError(err, "Instagram insights");
        }
        break;
      }
      continue;
    }
  }

  return {
    reach: typeof parsed.reach === "number" ? parsed.reach : null,
    views: typeof parsed.views === "number" ? parsed.views : null,
    shares: typeof parsed.shares === "number" ? parsed.shares : null,
    saves: typeof parsed.saved === "number" ? parsed.saved : null,
  };
}

async function fetchIgCommentsForMedia(params: {
  mediaId: string;
  host: MetaHost;
  accessToken: string;
  maxForThisPost: number;
  deadlineMs: number;
  graphFetch: GraphFetchFn;
}): Promise<{ comments: FetchedCommentItem[]; hitCap: boolean }> {
  const collected: FetchedCommentItem[] = [];
  let hitCap = false;
  let nextUrl: string | undefined = `/${params.mediaId}/comments`;
  let isFirstPage = true;

  while (nextUrl && collected.length < params.maxForThisPost) {
    if (Date.now() >= params.deadlineMs) {
      hitCap = true;
      break;
    }

    const res: RawIgCommentsResponse = await params.graphFetch<RawIgCommentsResponse>(
      nextUrl,
      isFirstPage
        ? {
            host: params.host,
            method: "GET",
            // Zero PII: never request username or from fields
            query: { fields: "id,text,timestamp", limit: 50 },
            accessToken: params.accessToken,
            timeoutMs: 8000,
          }
        : {
            host: params.host,
            method: "GET",
            accessToken: params.accessToken,
            timeoutMs: 8000,
          }
    );
    isFirstPage = false;

    for (const c of res.data ?? []) {
      if (!c.id || !c.text?.trim()) continue;
      if (collected.length >= params.maxForThisPost) {
        hitCap = true;
        break;
      }
      collected.push({
        id: c.id,
        postId: params.mediaId,
        text: c.text,
        publishedAt: c.timestamp,
      });
    }

    if (collected.length >= params.maxForThisPost) {
      if (res.paging?.next) hitCap = true;
      break;
    }
    nextUrl = res.paging?.next;
  }

  return { comments: collected, hitCap };
}

export async function fetchInstagramCampaignData(params: {
  igAccountId: string;
  host: MetaHost;
  accessToken: string;
  fromMs: number;
  toMs: number;
  timeBudgetMs?: number;
  graphFetch?: GraphFetchFn;
}): Promise<FetcherResult> {
  const graphFetch = params.graphFetch ?? metaGraphFetch;
  const deadlineMs =
    Date.now() + (params.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);

  const rawInWindow: RawIgMediaNode[] = [];
  let truncated = false;
  let nextUrl: string | undefined = `/${params.igAccountId}/media`;
  let isFirstPage = true;
  let pagesFetched = 0;

  try {
    while (nextUrl && rawInWindow.length < MAX_POSTS && pagesFetched < 10) {
      if (Date.now() >= deadlineMs) {
        truncated = true;
        break;
      }

      const res: RawIgMediaListResponse =
        await graphFetch<RawIgMediaListResponse>(
          nextUrl,
          isFirstPage
            ? {
                host: params.host,
                method: "GET",
                query: {
                  fields:
                    "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count",
                  limit: 50,
                },
                accessToken: params.accessToken,
                timeoutMs: 10_000,
              }
            : {
                host: params.host,
                method: "GET",
                accessToken: params.accessToken,
                timeoutMs: 10_000,
              }
        );
      isFirstPage = false;
      pagesFetched += 1;

      const items = res.data ?? [];
      if (items.length === 0) break;

      let allOlderThanFrom = true;
      for (const item of items) {
        const ts = item.timestamp ? Date.parse(item.timestamp) : NaN;
        if (!Number.isFinite(ts)) continue;
        if (ts >= params.fromMs) {
          allOlderThanFrom = false;
        }
        if (ts >= params.fromMs && ts <= params.toMs) {
          if (rawInWindow.length >= MAX_POSTS) {
            truncated = true;
            break;
          }
          rawInWindow.push(item);
        }
      }

      if (rawInWindow.length >= MAX_POSTS) {
        if (res.paging?.next) truncated = true;
        break;
      }

      // IG media is returned newest-first; stop once page items are all older than fromMs
      if (allOlderThanFrom) break;
      nextUrl = res.paging?.next;
    }
  } catch (err) {
    throw mapMetaErrorToCampaignError(err, "Instagram media");
  }

  const posts: FetchedPostItem[] = new Array(rawInWindow.length);
  const allComments: FetchedCommentItem[] = [];
  let totalCommentsCollected = 0;

  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(CONCURRENCY, rawInWindow.length) },
    async () => {
      while (cursor < rawInWindow.length) {
        const idx = cursor++;
        const node = rawInWindow[idx];
        if (Date.now() >= deadlineMs) {
          truncated = true;
        }

        const insights =
          Date.now() < deadlineMs
            ? await fetchIgMediaInsights(
                node,
                params.host,
                params.accessToken,
                graphFetch
              )
            : { reach: null, views: null, shares: null, saves: null };

        const remainingTotal = MAX_COMMENTS_TOTAL - totalCommentsCollected;
        const maxForPost = Math.min(
          MAX_COMMENTS_PER_POST,
          Math.max(0, remainingTotal)
        );

        if (maxForPost === 0 && (node.comments_count ?? 0) > 0) {
          truncated = true;
        }

        if (
          maxForPost > 0 &&
          (node.comments_count ?? 0) > 0 &&
          Date.now() < deadlineMs
        ) {
          try {
            const { comments, hitCap } = await fetchIgCommentsForMedia({
              mediaId: node.id,
              host: params.host,
              accessToken: params.accessToken,
              maxForThisPost: maxForPost,
              deadlineMs,
              graphFetch,
            });
            if (hitCap) truncated = true;
            for (const c of comments) {
              if (totalCommentsCollected >= MAX_COMMENTS_TOTAL) {
                truncated = true;
                break;
              }
              totalCommentsCollected += 1;
              allComments.push(c);
            }
          } catch (err) {
            if (
              err instanceof MetaApiError &&
              (err.isPermissionError || err.isAuthError || err.isRateLimit)
            ) {
              throw mapMetaErrorToCampaignError(err, "Instagram comments");
            }
          }
        }

        const typeLabel =
          node.media_product_type === "REELS"
            ? "reel"
            : (node.media_type || "post").toLowerCase();

        posts[idx] = {
          id: node.id,
          type: typeLabel,
          permalink: node.permalink ?? null,
          publishedAt: node.timestamp || new Date().toISOString(),
          captionPreview: (node.caption || "").slice(0, 140),
          impressions: insights.views,
          metrics: {
            reach: insights.reach,
            likes: typeof node.like_count === "number" ? node.like_count : null,
            comments:
              typeof node.comments_count === "number"
                ? node.comments_count
                : null,
            shares: insights.shares,
            saves: insights.saves,
            views: insights.views,
          },
        };
      }
    }
  );

  await Promise.all(workers);

  return {
    posts: posts.filter(Boolean),
    comments: allComments,
    truncated,
  };
}

