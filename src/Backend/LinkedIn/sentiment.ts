import {
  getPostCommentsForClient,
  getPostSocialMetadataForClient,
  listOrganizationPostsForClient,
  LinkedInCommunityError,
  toCommentSentimentInput,
  type CommentSentimentInput,
  type LinkedInReactionType,
} from "./community";
import {
  DEVANAGARI_NEGATIVE_WORDS,
  DEVANAGARI_POSITIVE_WORDS,
  ENGLISH_NEGATIVE_PHRASES,
  ENGLISH_NEGATIVE_WORDS,
  ENGLISH_POSITIVE_PHRASES,
  ENGLISH_POSITIVE_WORDS,
  HINGLISH_NEGATIVE_PHRASES,
  HINGLISH_NEGATIVE_WORDS,
  HINGLISH_POSITIVE_PHRASES,
  HINGLISH_POSITIVE_WORDS,
  INTENSIFIER_WORDS,
  NEGATIVE_EMOJIS,
  NEGATION_BRIDGE_WORDS,
  NEGATION_WORDS,
  POSITIVE_EMOJIS,
  REACTION_OVERALL_WEIGHT,
  REACTION_SATURATION,
  REACTION_SENTIMENT_TABLE,
  TRAILING_NEGATION_WORDS,
} from "./sentiment-lexicon";
import type { LinkedInStore } from "./store";
import type { UsageTrackerLike } from "./community";

export type SentimentLabel = "positive" | "neutral" | "negative";
export type OverallMoodLabel =
  | "Mostly positive"
  | "Mixed"
  | "Mostly negative"
  | "Not enough data";
export type SentimentWindowDays = 7 | 30 | 90;

export interface CommentSentimentSummary {
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  commentScore: number;
}

export type LinkedInReactionCounts = Partial<Record<LinkedInReactionType, number>>;

export interface PostSentimentSummary extends CommentSentimentSummary {
  postUrn: string;
  organizationId: string;
  windowDays: SentimentWindowDays;
  reactionCounts: LinkedInReactionCounts;
  totalReactions: number;
  overallMood: OverallMoodLabel;
  analyzedAt: string;
}

const POSITIVE_SET = new Set<string>([
  ...ENGLISH_POSITIVE_WORDS,
  ...HINGLISH_POSITIVE_WORDS,
  ...DEVANAGARI_POSITIVE_WORDS,
]);

const NEGATIVE_SET = new Set<string>([
  ...ENGLISH_NEGATIVE_WORDS,
  ...HINGLISH_NEGATIVE_WORDS,
  ...DEVANAGARI_NEGATIVE_WORDS,
]);

const NEGATION_SET = new Set<string>(NEGATION_WORDS);
const TRAILING_NEGATION_SET = new Set<string>(TRAILING_NEGATION_WORDS);
const NEGATION_BRIDGE_SET = new Set<string>(NEGATION_BRIDGE_WORDS);
const INTENSIFIER_SET = new Set<string>(INTENSIFIER_WORDS);

const POSITIVE_PHRASES = [
  ...ENGLISH_POSITIVE_PHRASES,
  ...HINGLISH_POSITIVE_PHRASES,
];
const NEGATIVE_PHRASES = [
  ...ENGLISH_NEGATIVE_PHRASES,
  ...HINGLISH_NEGATIVE_PHRASES,
];

function normalizeForTokens(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreCommentText(rawText: string): SentimentLabel {
  const trimmed = rawText.trim();
  if (!trimmed) return "neutral";

  let score = 0;

  // 1. Score emojis directly from raw text
  for (const emoji of POSITIVE_EMOJIS) {
    if (trimmed.includes(emoji)) {
      const count = trimmed.split(emoji).length - 1;
      score += count;
    }
  }
  for (const emoji of NEGATIVE_EMOJIS) {
    if (trimmed.includes(emoji)) {
      const count = trimmed.split(emoji).length - 1;
      score -= count;
    }
  }

  const normalized = normalizeForTokens(trimmed);
  if (!normalized) {
    if (score > 0) return "positive";
    if (score < 0) return "negative";
    return "neutral";
  }

  // 2. Match multi-word phrases (removing matched phrases to avoid double counting)
  let remaining = ` ${normalized} `;
  for (const phrase of NEGATIVE_PHRASES) {
    const padded = ` ${phrase} `;
    if (remaining.includes(padded)) {
      score -= 1.5;
      remaining = remaining.split(padded).join(" ");
    }
  }
  for (const phrase of POSITIVE_PHRASES) {
    const padded = ` ${phrase} `;
    if (remaining.includes(padded)) {
      score += 1.5;
      remaining = remaining.split(padded).join(" ");
    }
  }

  // 3. Token-level scoring with English/Hinglish/Devanagari negation & intensifiers
  const tokens = remaining.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    let polarity = 0;
    if (POSITIVE_SET.has(token)) polarity = 1;
    else if (NEGATIVE_SET.has(token)) polarity = -1;

    if (polarity === 0) continue;

    const prev1 = i > 0 ? tokens[i - 1] : "";
    const prev2 = i > 1 ? tokens[i - 2] : "";
    const next1 = i + 1 < tokens.length ? tokens[i + 1] : "";

    // Leading negation: "not good", "nahi accha", or across a bridge word ("not very good").
    // Trailing negation only for Hindi word order ("accha nahi", "अच्छा नहीं").
    const negated =
      NEGATION_SET.has(prev1) ||
      (NEGATION_SET.has(prev2) && NEGATION_BRIDGE_SET.has(prev1)) ||
      TRAILING_NEGATION_SET.has(next1);

    const intensified =
      INTENSIFIER_SET.has(prev1) || INTENSIFIER_SET.has(prev2);

    const weight = intensified ? 1.5 : 1;
    score += (negated ? -polarity : polarity) * weight;
  }

  if (score > 0) return "positive";
  if (score < 0) return "negative";
  return "neutral";
}

/**
 * Pure, dependency-free in-memory sentiment analyzer for LinkedIn comments.
 * Swap this function's implementation to integrate an AI model without changing callers.
 */
export function analyzeSentiment(
  inputs: CommentSentimentInput[]
): CommentSentimentSummary {
  let positive = 0;
  let neutral = 0;
  let negative = 0;

  for (const item of inputs) {
    const label = scoreCommentText(item.text);
    if (label === "positive") positive += 1;
    else if (label === "negative") negative += 1;
    else neutral += 1;
  }

  const total = inputs.length;
  const commentScore =
    total > 0 ? Math.round(((positive - negative) / total) * 100) / 100 : 0;

  return {
    positive,
    neutral,
    negative,
    total,
    commentScore,
  };
}

/**
 * Computes overall mood label from comment sentiment score and a small positive reaction weight.
 * Reactions are all positive signals, so they are reported separately and lightly weighted here:
 * the boost grows with reaction volume and never exceeds REACTION_OVERALL_WEIGHT.
 */
export function computeOverallMood(
  commentSummary: CommentSentimentSummary,
  reactionCounts: LinkedInReactionCounts
): OverallMoodLabel {
  let weightedReactionSignal = 0;
  let totalReactions = 0;

  for (const [type, cfg] of Object.entries(REACTION_SENTIMENT_TABLE)) {
    const count = reactionCounts[type as LinkedInReactionType] ?? 0;
    if (count > 0) {
      totalReactions += count;
      weightedReactionSignal += count * cfg.signal;
    }
  }

  if (commentSummary.total === 0 && totalReactions === 0) {
    return "Not enough data";
  }

  // Average reaction signal (-1..1), scaled by volume: 1 reaction ≈ 5% of the max boost,
  // REACTION_SATURATION reactions = 50%, many more approach REACTION_OVERALL_WEIGHT.
  const avgSignal =
    totalReactions > 0 ? weightedReactionSignal / totalReactions : 0;
  const volumeFactor = totalReactions / (totalReactions + REACTION_SATURATION);
  const reactionBoost = avgSignal * volumeFactor * REACTION_OVERALL_WEIGHT;

  const combined =
    commentSummary.total > 0
      ? commentSummary.commentScore + reactionBoost
      : reactionBoost;

  if (combined >= 0.2) return "Mostly positive";
  if (combined <= -0.2) return "Mostly negative";
  // With no comments, a handful of reactions is not evidence of mixed feelings.
  if (commentSummary.total === 0) return "Not enough data";
  return "Mixed";
}

/**
 * Fetches comments & reaction counts using existing LinkedIn community helpers (respecting
 * 80%/95% usage guards), filters comments to the requested day window, and analyzes in memory.
 */
export async function getPostSentimentForClient(params: {
  workspaceId: string;
  organizationId: string | number;
  postUrn: string;
  days: SentimentWindowDays;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
  now?: Date;
}): Promise<PostSentimentSummary> {
  const now = params.now ?? new Date();
  const cutoffMs = now.getTime() - params.days * 24 * 60 * 60 * 1000;
  const orgIdStr = String(params.organizationId).trim();
  const organizationUrn = orgIdStr.startsWith("urn:li:organization:")
    ? orgIdStr
    : `urn:li:organization:${orgIdStr}`;

  const [socialMetadata, commentsRes] = await Promise.all([
    getPostSocialMetadataForClient({
      clientId: params.workspaceId,
      organizationId: params.organizationId,
      postUrn: params.postUrn,
      store: params.store,
      apiVersion: params.apiVersion,
      tracker: params.tracker,
    }),
    getPostCommentsForClient({
      clientId: params.workspaceId,
      organizationId: params.organizationId,
      postUrn: params.postUrn,
      start: 0,
      count: 100,
      store: params.store,
      apiVersion: params.apiVersion,
      tracker: params.tracker,
    }),
  ]);

  const windowedInputs: CommentSentimentInput[] = commentsRes.comments
    .filter((comment) => {
      if (!comment.createdAt) return false;
      const ts = Date.parse(comment.createdAt);
      return Number.isFinite(ts) && ts >= cutoffMs && ts <= now.getTime();
    })
    .map((comment) =>
      toCommentSentimentInput(organizationUrn, params.postUrn, comment)
    );

  const commentSummary = analyzeSentiment(windowedInputs);

  const reactionCounts: LinkedInReactionCounts = {};
  let totalReactions = 0;
  for (const type of Object.keys(REACTION_SENTIMENT_TABLE) as Array<
    Exclude<LinkedInReactionType, "MAYBE">
  >) {
    const count = socialMetadata.reactionsByType?.[type] ?? 0;
    if (count > 0) {
      reactionCounts[type] = count;
      totalReactions += count;
    }
  }

  const overallMood = computeOverallMood(commentSummary, reactionCounts);

  return {
    ...commentSummary,
    postUrn: params.postUrn,
    organizationId: orgIdStr,
    windowDays: params.days,
    reactionCounts,
    totalReactions,
    overallMood,
    analyzedAt: now.toISOString(),
  };
}

/** Per-post row of a page sentiment report. Counts only: no comment text or commenter data. */
export interface PageSentimentPostRow extends CommentSentimentSummary {
  postUrn: string;
  createdAt: string | null;
  /** First 140 chars of the Page's own post, for display only. Never persisted. */
  textPreview: string;
  totalReactions: number;
  overallMood: OverallMoodLabel;
}

export interface PageSentimentSummary extends CommentSentimentSummary {
  organizationId: string;
  windowDays: SentimentWindowDays;
  reactionCounts: LinkedInReactionCounts;
  totalReactions: number;
  overallMood: OverallMoodLabel;
  /** Published posts created inside the window that were found in the scanned feed. */
  postsInWindow: number;
  postsAnalyzed: number;
  /** Posts that failed to load (other than a usage/rate limit, which stops the scan). */
  postsFailed: number;
  /** True when a usage or rate limit stopped the scan early, or posts were capped. */
  partial: boolean;
  partialReason: "usage_limit" | "post_cap" | null;
  posts: PageSentimentPostRow[];
  analyzedAt: string;
}

/** Most recent posts analyzed per run. Each post costs 2 LinkedIn API calls. */
export const PAGE_SENTIMENT_MAX_POSTS = 20;
/** Feed pages (25 posts each) scanned to find posts inside the window. */
const PAGE_SENTIMENT_MAX_FEED_PAGES = 2;
const FEED_PAGE_SIZE = 25;
const PAGE_SENTIMENT_CONCURRENCY = 3;

function isStopError(err: unknown): boolean {
  return (
    err instanceof LinkedInCommunityError &&
    (err.code === "usage_limit_reached" || err.code === "rate_limited")
  );
}

/**
 * Company Page sentiment: analyzes comments and reactions across the Page's own posts
 * created in the last 7/30/90 days (newest PAGE_SENTIMENT_MAX_POSTS), reusing the
 * per-post analyzer. Stops early (and reports `partial`) if the usage guard or LinkedIn
 * rate limit is hit, returning whatever was analyzed so far.
 */
export async function getPageSentimentForClient(params: {
  workspaceId: string;
  organizationId: string | number;
  days: SentimentWindowDays;
  maxPosts?: number;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
  now?: Date;
}): Promise<PageSentimentSummary> {
  const now = params.now ?? new Date();
  const cutoffMs = now.getTime() - params.days * 24 * 60 * 60 * 1000;
  const maxPosts = Math.max(1, params.maxPosts ?? PAGE_SENTIMENT_MAX_POSTS);
  const orgIdStr = String(params.organizationId).trim();

  // 1. Collect published posts created inside the window.
  const inWindow: Array<{ postUrn: string; createdAt: string; textPreview: string }> = [];
  const seen = new Set<string>();
  for (let page = 0; page < PAGE_SENTIMENT_MAX_FEED_PAGES; page++) {
    const res = await listOrganizationPostsForClient({
      clientId: params.workspaceId,
      organizationId: params.organizationId,
      start: page * FEED_PAGE_SIZE,
      count: FEED_PAGE_SIZE,
      includeCounts: false,
      store: params.store,
      apiVersion: params.apiVersion,
      tracker: params.tracker,
    });
    let anyInWindow = false;
    for (const post of res.posts) {
      if (!post.postUrn || seen.has(post.postUrn) || !post.createdAt) continue;
      if (post.lifecycleState !== "PUBLISHED") continue;
      const ts = Date.parse(post.createdAt);
      if (!Number.isFinite(ts) || ts < cutoffMs || ts > now.getTime()) continue;
      seen.add(post.postUrn);
      anyInWindow = true;
      inWindow.push({
        postUrn: post.postUrn,
        createdAt: post.createdAt,
        textPreview: post.textPreview,
      });
    }
    // Stop when the feed is exhausted or a whole page is older than the window.
    if (res.posts.length < FEED_PAGE_SIZE || !anyInWindow) break;
  }

  inWindow.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const targets = inWindow.slice(0, maxPosts);

  // 2. Analyze each post (small concurrency), stopping on usage/rate limits.
  const rows: PageSentimentPostRow[] = [];
  const reactionCounts: LinkedInReactionCounts = {};
  let postsFailed = 0;
  let stopped = false;
  let positive = 0;
  let neutral = 0;
  let negative = 0;

  for (let i = 0; i < targets.length && !stopped; i += PAGE_SENTIMENT_CONCURRENCY) {
    const batch = targets.slice(i, i + PAGE_SENTIMENT_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((t) =>
        getPostSentimentForClient({
          workspaceId: params.workspaceId,
          organizationId: params.organizationId,
          postUrn: t.postUrn,
          days: params.days,
          store: params.store,
          apiVersion: params.apiVersion,
          tracker: params.tracker,
          now,
        })
      )
    );

    results.forEach((r, idx) => {
      if (r.status === "rejected") {
        if (isStopError(r.reason)) stopped = true;
        else postsFailed += 1;
        return;
      }
      const s = r.value;
      positive += s.positive;
      neutral += s.neutral;
      negative += s.negative;
      for (const [type, count] of Object.entries(s.reactionCounts)) {
        const key = type as LinkedInReactionType;
        reactionCounts[key] = (reactionCounts[key] ?? 0) + (count ?? 0);
      }
      rows.push({
        postUrn: s.postUrn,
        createdAt: batch[idx].createdAt,
        textPreview: batch[idx].textPreview,
        positive: s.positive,
        neutral: s.neutral,
        negative: s.negative,
        total: s.total,
        commentScore: s.commentScore,
        totalReactions: s.totalReactions,
        overallMood: s.overallMood,
      });
    });
  }

  // If every post failed for a non-limit reason, surface the error instead of an empty report.
  if (targets.length > 0 && rows.length === 0 && !stopped) {
    throw new LinkedInCommunityError(
      502,
      "linkedin_rejected",
      "Could not load comments for any post on this Page."
    );
  }
  if (targets.length > 0 && rows.length === 0 && stopped) {
    throw new LinkedInCommunityError(
      429,
      "usage_limit_reached",
      "LinkedIn usage limit reached before any post could be analyzed. Try again later."
    );
  }

  const total = positive + neutral + negative;
  const commentSummary: CommentSentimentSummary = {
    positive,
    neutral,
    negative,
    total,
    commentScore:
      total > 0 ? Math.round(((positive - negative) / total) * 100) / 100 : 0,
  };
  const totalReactions = Object.values(reactionCounts).reduce(
    (sum, n) => sum + (n ?? 0),
    0
  );

  rows.sort(
    (a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? "")
  );

  const capped = inWindow.length > targets.length;
  return {
    ...commentSummary,
    organizationId: orgIdStr,
    windowDays: params.days,
    reactionCounts,
    totalReactions,
    overallMood: computeOverallMood(commentSummary, reactionCounts),
    postsInWindow: inWindow.length,
    postsAnalyzed: rows.length,
    postsFailed,
    partial: stopped || capped,
    partialReason: stopped ? "usage_limit" : capped ? "post_cap" : null,
    posts: rows,
    analyzedAt: now.toISOString(),
  };
}
