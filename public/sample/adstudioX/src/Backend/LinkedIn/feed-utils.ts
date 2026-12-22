import type { SocialMetadataSummary } from "./community";

export type PostFeedFilter = "ALL" | "PUBLISHED" | "DRAFT";

export interface FeedPostItem {
  postUrn: string;
  createdAt: string | null;
  lifecycleState: string;
  text: string;
  textPreview: string;
  imageUrns: string[];
  localImageUrls?: string[];
  reshareParentUrn?: string | null;
  isReshareDisabledByAuthor?: boolean;
  counts: SocialMetadataSummary | null;
}

/**
 * Merges session-created posts with fetched posts by postUrn (no duplicates).
 * Preserves localImageUrls if the fetched post doesn't have resolved URLs yet.
 */
export function mergePostsByUrn(
  sessionPosts: FeedPostItem[],
  fetchedPosts: FeedPostItem[]
): FeedPostItem[] {
  const byUrn = new Map<string, FeedPostItem>();

  for (const post of sessionPosts) {
    if (!post.postUrn) continue;
    byUrn.set(post.postUrn, post);
  }

  for (const post of fetchedPosts) {
    if (!post.postUrn) continue;
    const existing = byUrn.get(post.postUrn);
    if (existing) {
      byUrn.set(post.postUrn, {
        ...post,
        localImageUrls: existing.localImageUrls ?? post.localImageUrls,
        counts: post.counts ?? existing.counts,
      });
    } else {
      byUrn.set(post.postUrn, post);
    }
  }

  return Array.from(byUrn.values());
}

export function filterPostsByStatus(
  posts: FeedPostItem[],
  filter: PostFeedFilter
): FeedPostItem[] {
  if (filter === "ALL") return posts;
  return posts.filter(
    (p) => p.lifecycleState.toUpperCase() === filter
  );
}

export function countPostsByStatus(posts: FeedPostItem[]): {
  all: number;
  published: number;
  draft: number;
} {
  let published = 0;
  let draft = 0;
  for (const p of posts) {
    const state = p.lifecycleState.toUpperCase();
    if (state === "PUBLISHED") published += 1;
    else if (state === "DRAFT") draft += 1;
  }
  return { all: posts.length, published, draft };
}

export function resolvePostAdsConnectRedirect(
  nextFlag?: string | null
): string {
  if (nextFlag?.trim() === "community") {
    return "/v1/auth/linkedin/community";
  }
  return "/dashboard?linkedin=connected";
}

export type LinkedInConnectTarget = "both" | "ads" | "community" | "none";

export function getLinkedInConnectAction(
  adsConnected: boolean,
  communityConnected: boolean
): { target: LinkedInConnectTarget; href: string | null } {
  if (adsConnected && communityConnected) {
    return { target: "none", href: null };
  }
  if (!adsConnected && !communityConnected) {
    return { target: "both", href: "/v1/auth/linkedin?next=community" };
  }
  if (!adsConnected) {
    return { target: "ads", href: "/v1/auth/linkedin" };
  }
  return { target: "community", href: "/v1/auth/linkedin/community" };
}

export interface PageFeedCacheEntry {
  posts: FeedPostItem[];
  nextStart: number;
  hasMore: boolean;
  loaded: boolean;
}

export function upsertPageFeedCache(
  cache: Record<string, PageFeedCacheEntry>,
  orgId: string,
  fetchedPosts: FeedPostItem[],
  start: number,
  count: number,
  append: boolean
): Record<string, PageFeedCacheEntry> {
  const existing = cache[orgId];
  const nextPosts = append && existing
    ? mergePostsByUrn(existing.posts, fetchedPosts)
    : fetchedPosts;
  return {
    ...cache,
    [orgId]: {
      posts: nextPosts,
      nextStart: start + fetchedPosts.length,
      hasMore: fetchedPosts.length >= count,
      loaded: true,
    },
  };
}

export function prependSessionPostToCache(
  cache: Record<string, PageFeedCacheEntry>,
  orgId: string,
  newPost: FeedPostItem
): Record<string, PageFeedCacheEntry> {
  const existing = cache[orgId];
  const merged = mergePostsByUrn([newPost], existing?.posts ?? []);
  return {
    ...cache,
    [orgId]: {
      posts: merged,
      nextStart: existing?.nextStart ?? merged.length,
      hasMore: existing?.hasMore ?? false,
      loaded: existing?.loaded ?? true,
    },
  };
}
