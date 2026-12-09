interface RateBucket {
  timestamps: number[];
}

declare global {
  var __adstudioxStorageRateBuckets: Map<string, RateBucket> | undefined;
}

function getSharedBucketStore(): Map<string, RateBucket> {
  if (!globalThis.__adstudioxStorageRateBuckets) {
    globalThis.__adstudioxStorageRateBuckets = new Map<string, RateBucket>();
  }
  return globalThis.__adstudioxStorageRateBuckets;
}

/**
 * Sliding-window rate check shared across BYOS storage connectors.
 */
export function consumeRateLimitToken(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const store = getSharedBucketStore();
  const existing = store.get(params.key) ?? { timestamps: [] };

  const activeTimestamps = existing.timestamps.filter(
    (ts) => now - ts < params.windowMs
  );

  if (activeTimestamps.length >= params.maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  activeTimestamps.push(now);
  store.set(params.key, { timestamps: activeTimestamps });
  return {
    allowed: true,
    remaining: Math.max(0, params.maxRequests - activeTimestamps.length),
  };
}
