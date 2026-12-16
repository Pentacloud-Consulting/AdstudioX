import type { CampaignAnalysis } from "./analysis.types";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const REFRESH_COOLDOWN_MS = 30 * 1000; // 30 seconds per campaign
const MAX_CACHE_ENTRIES = 200;

interface CacheEntry {
  data: CampaignAnalysis;
  expiresAt: number;
}

const analysisCache = new Map<string, CacheEntry>();
const lastRefreshByCampaign = new Map<string, number>();

export function buildAnalysisCacheKey(params: {
  workspaceId: string;
  campaignId: string;
  from: string;
  to: string;
}): string {
  return `${params.workspaceId}::${params.campaignId}::${params.from}::${params.to}`;
}

export function getCachedCampaignAnalysis(
  key: string,
  nowMs = Date.now()
): CampaignAnalysis | null {
  const entry = analysisCache.get(key);
  if (!entry) return null;
  if (nowMs >= entry.expiresAt) {
    analysisCache.delete(key);
    return null;
  }
  return entry.data;
}

export function setCachedCampaignAnalysis(
  key: string,
  data: CampaignAnalysis,
  nowMs = Date.now()
): void {
  if (analysisCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = analysisCache.keys().next().value;
    if (firstKey) analysisCache.delete(firstKey);
  }
  analysisCache.set(key, {
    data,
    expiresAt: nowMs + CACHE_TTL_MS,
  });
}

export function canForceRefreshCampaign(
  workspaceId: string,
  campaignId: string,
  nowMs = Date.now()
): boolean {
  const key = `${workspaceId}::${campaignId}`;
  const prev = lastRefreshByCampaign.get(key);
  if (prev !== undefined && nowMs - prev < REFRESH_COOLDOWN_MS) {
    return false;
  }
  lastRefreshByCampaign.set(key, nowMs);
  return true;
}

export function clearAnalysisCacheForTests(): void {
  analysisCache.clear();
  lastRefreshByCampaign.clear();
}

