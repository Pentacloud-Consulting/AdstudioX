import { MetaApiError, metaGraphFetch } from "@/Backend/Meta/graphClient";
import {
  type FacebookReactionsBreakdown,
  type FetchedCommentItem,
  type FetchedPostItem,
  type FetcherResult,
} from "../analysis.types";
import {
  mapMetaErrorToCampaignError,
  type GraphFetchFn,
} from "./instagram.fetcher";

const MAX_POSTS = 50;
const MAX_COMMENTS_PER_POST = 200;
const MAX_COMMENTS_TOTAL = 1000;
const CONCURRENCY = 5;
const DEFAULT_TIME_BUDGET_MS = 25_000;

interface RawCountSummary {
  summary?: { total_count?: number };
}

interface RawFbPostNode {
  id: string;
  message?: string;
  story?: string;
  created_time?: string;
  permalink_url?: string;
  shares?: { count?: number };
  comments?: RawCountSummary;
  like?: RawCountSummary;
  love?: RawCountSummary;
  haha?: RawCountSummary;
  wow?: RawCountSummary;
  sad?: RawCountSummary;
  angry?: RawCountSummary;
}

interface RawFbPostListResponse {
  data?: RawFbPostNode[];
  paging?: { next?: string };
}

interface RawFbInsightsResponse {
  data?: Array<{
    name?: string;
    values?: Array<{ value?: number | Record<string, number> }>;
  }>;
}

interface RawFbCommentsResponse {
  data?: Array<{
    id?: string;
    message?: string;
    created_time?: string;
  }>;
  paging?: { next?: string };
}

function parseInsights(res: RawFbInsightsResponse): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of res.data ?? []) {
    if (!item.name) continue;
    const v = item.values?.[0]?.value;
    if (typeof v === "number" && Number.isFinite(v)) {
      out[item.name] = v;
    }
  }
  return out;
}

async function fetchFbPostInsights(
  postId: string,
  accessToken: string,
  graphFetch: GraphFetchFn
): Promise<{ reach: number | null; views: number | null }> {
  // Graph API v27.0: post_media_view replaces deprecated post_impressions in newer Graph versions;
  // probe post_media_view first, then post_impressions_unique as reach if available.
  const metricCandidates = [
    "post_media_view",
    "post_impressions_unique,post_impressions",
  ];

  const collected: Record<string, number> = {};
  for (const metric of metricCandidates) {
    try {
      const res = await graphFetch<RawFbInsightsResponse>(
        `/${postId}/insights`,
        {
          host: "facebook",
          method: "GET",
          query: { metric },
          accessToken,
          timeoutMs: 8000,
        }
      );
      Object.assign(collected, parseInsights(res));
    } catch (err) {
      if (
        err instanceof MetaApiError &&
        (err.isAuthError || err.isRateLimit)
      ) {
        throw mapMetaErrorToCampaignError(err, "Facebook post insights");
      }
    }
  }

  const views =
    typeof collected.post_media_view === "number"
      ? collected.post_media_view
      : typeof collected.post_impressions === "number"
      ? collected.post_impressions
      : null;

  const reach =
    typeof collected.post_impressions_unique === "number"
      ? collected.post_impressions_unique
      : null;

  return { reach, views };
}

async function fetchFbCommentsForPost(params: {
  postId: string;
  accessToken: string;
  maxForThisPost: number;
  deadlineMs: number;
  graphFetch: GraphFetchFn;
}): Promise<{ comments: FetchedCommentItem[]; hitCap: boolean }> {
  const collected: FetchedCommentItem[] = [];
  let hitCap = false;
  let nextUrl: string | undefined = `/${params.postId}/comments`;
  let isFirstPage = true;

  while (nextUrl && collected.length < params.maxForThisPost) {
    if (Date.now() >= params.deadlineMs) {
      hitCap = true;
      break;
    }

    const res: RawFbCommentsResponse =
      await params.graphFetch<RawFbCommentsResponse>(
        nextUrl,
        isFirstPage
          ? {
              host: "facebook",
              method: "GET",
              // Zero PII: never request commenter `from` field
              query: {
                fields: "id,message,created_time",
                filter: "stream",
                limit: 50,
              },
              accessToken: params.accessToken,
              timeoutMs: 8000,
            }
          : {
              host: "facebook",
              method: "GET",
              accessToken: params.accessToken,
              timeoutMs: 8000,
            }
      );
    isFirstPage = false;

    for (const c of res.data ?? []) {
      if (!c.id || !c.message?.trim()) continue;
      if (collected.length >= params.maxForThisPost) {
        hitCap = true;
        break;
      }
      collected.push({
        id: c.id,
        postId: params.postId,
        text: c.message,
        publishedAt: c.created_time,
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

export async function fetchFacebookCampaignData(params: {
  pageId: string;
  accessToken: string;
  fromMs: number;
  toMs: number;
  timeBudgetMs?: number;
  graphFetch?: GraphFetchFn;
}): Promise<FetcherResult> {
  const graphFetch = params.graphFetch ?? metaGraphFetch;
  const deadlineMs =
    Date.now() + (params.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);

  const sinceUnix = Math.floor(params.fromMs / 1000);
  const untilUnix = Math.ceil(params.toMs / 1000);

  const fieldsWithReactions = [
    "id",
    "message",
    "story",
    "created_time",
    "permalink_url",
    "shares",
    "comments.limit(0).summary(true)",
    "reactions.type(LIKE).limit(0).summary(total_count).as(like)",
    "reactions.type(LOVE).limit(0).summary(total_count).as(love)",
    "reactions.type(HAHA).limit(0).summary(total_count).as(haha)",
    "reactions.type(WOW).limit(0).summary(total_count).as(wow)",
    "reactions.type(SAD).limit(0).summary(total_count).as(sad)",
    "reactions.type(ANGRY).limit(0).summary(total_count).as(angry)",
  ].join(",");

  const rawInWindow: RawFbPostNode[] = [];
  let truncated = false;
  let nextUrl: string | undefined = `/${params.pageId}/published_posts`;
  let isFirstPage = true;
  let pagesFetched = 0;

  try {
    while (nextUrl && rawInWindow.length < MAX_POSTS && pagesFetched < 10) {
      if (Date.now() >= deadlineMs) {
        truncated = true;
        break;
      }

      const res: RawFbPostListResponse =
        await graphFetch<RawFbPostListResponse>(
          nextUrl,
          isFirstPage
            ? {
                host: "facebook",
                method: "GET",
                query: {
                  fields: fieldsWithReactions,
                  since: sinceUnix,
                  until: untilUnix,
                  limit: 50,
                },
                accessToken: params.accessToken,
                timeoutMs: 10_000,
              }
            : {
                host: "facebook",
                method: "GET",
                accessToken: params.accessToken,
                timeoutMs: 10_000,
              }
        );
      isFirstPage = false;
      pagesFetched += 1;

      const items = res.data ?? [];
      if (items.length === 0) break;

      for (const item of items) {
        const ts = item.created_time ? Date.parse(item.created_time) : NaN;
        if (Number.isFinite(ts) && (ts < params.fromMs || ts > params.toMs)) {
          continue;
        }
        if (rawInWindow.length >= MAX_POSTS) {
          truncated = true;
          break;
        }
        rawInWindow.push(item);
      }

      if (rawInWindow.length >= MAX_POSTS) {
        if (res.paging?.next) truncated = true;
        break;
      }
      nextUrl = res.paging?.next;
    }
  } catch (err) {
    throw mapMetaErrorToCampaignError(err, "Facebook page posts");
  }

  const totalReactions: FacebookReactionsBreakdown = {
    like: 0,
    love: 0,
    haha: 0,
    wow: 0,
    sad: 0,
    angry: 0,
  };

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

        const postReactions: FacebookReactionsBreakdown = {
          like: node.like?.summary?.total_count ?? 0,
          love: node.love?.summary?.total_count ?? 0,
          haha: node.haha?.summary?.total_count ?? 0,
          wow: node.wow?.summary?.total_count ?? 0,
          sad: node.sad?.summary?.total_count ?? 0,
          angry: node.angry?.summary?.total_count ?? 0,
        };

        totalReactions.like += postReactions.like;
        totalReactions.love += postReactions.love;
        totalReactions.haha += postReactions.haha;
        totalReactions.wow += postReactions.wow;
        totalReactions.sad += postReactions.sad;
        totalReactions.angry += postReactions.angry;

        const reactionsSum =
          postReactions.like +
          postReactions.love +
          postReactions.haha +
          postReactions.wow +
          postReactions.sad +
          postReactions.angry;

        const insights =
          Date.now() < deadlineMs
            ? await fetchFbPostInsights(
                node.id,
                params.accessToken,
                graphFetch
              )
            : { reach: null, views: null };

        const commentsCount =
          typeof node.comments?.summary?.total_count === "number"
            ? node.comments.summary.total_count
            : null;

        const remainingTotal = MAX_COMMENTS_TOTAL - totalCommentsCollected;
        const maxForPost = Math.min(
          MAX_COMMENTS_PER_POST,
          Math.max(0, remainingTotal)
        );

        if (maxForPost === 0 && (commentsCount ?? 0) > 0) {
          truncated = true;
        }

        if (
          maxForPost > 0 &&
          (commentsCount ?? 0) > 0 &&
          Date.now() < deadlineMs
        ) {
          try {
            const { comments, hitCap } = await fetchFbCommentsForPost({
              postId: node.id,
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
              (err.isAuthError || err.isRateLimit)
            ) {
              throw mapMetaErrorToCampaignError(err, "Facebook post comments");
            }
          }
        }

        posts[idx] = {
          id: node.id,
          type: "post",
          permalink: node.permalink_url ?? null,
          publishedAt: node.created_time || new Date().toISOString(),
          captionPreview: (node.message || node.story || "").slice(0, 140),
          impressions: insights.views,
          reactions: postReactions,
          metrics: {
            reach: insights.reach,
            likes: reactionsSum,
            comments: commentsCount,
            shares:
              typeof node.shares?.count === "number" ? node.shares.count : null,
            saves: null,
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
    reactions: totalReactions,
    truncated,
  };
}

