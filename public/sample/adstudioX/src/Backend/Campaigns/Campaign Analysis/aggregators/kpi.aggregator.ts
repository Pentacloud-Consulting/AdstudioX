import type { CampaignKpis, FetchedPostItem } from "../analysis.types";

function sumNullable(values: Array<number | null | undefined>): number | null {
  let hasAny = false;
  let total = 0;
  for (const val of values) {
    if (typeof val === "number" && Number.isFinite(val)) {
      hasAny = true;
      total += val;
    }
  }
  return hasAny ? total : null;
}

export function aggregateKpis(posts: FetchedPostItem[]): CampaignKpis {
  if (posts.length === 0) {
    return {
      reach: null,
      impressions: null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      engagementRate: null,
      postsCount: 0,
    };
  }

  const reach = sumNullable(posts.map((p) => p.metrics.reach));
  const impressions = sumNullable(
    posts.map((p) => p.impressions ?? p.metrics.views)
  );
  const likes = sumNullable(posts.map((p) => p.metrics.likes));
  const comments = sumNullable(posts.map((p) => p.metrics.comments));
  const shares = sumNullable(posts.map((p) => p.metrics.shares));
  const saves = sumNullable(posts.map((p) => p.metrics.saves));

  let engagementRate: number | null = null;
  if (typeof reach === "number" && reach > 0) {
    const numerator =
      (likes ?? 0) + (comments ?? 0) + (shares ?? 0) + (saves ?? 0);
    engagementRate = Number((numerator / reach).toFixed(4));
  }

  return {
    reach,
    impressions,
    likes,
    comments,
    shares,
    saves,
    engagementRate,
    postsCount: posts.length,
  };
}

