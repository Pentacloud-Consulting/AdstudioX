import { getLinkedInCollections } from "@/Backend/DB/linkedinModels";
import type { LinkedInAppKey } from "./config";

/**
 * LinkedIn Community API usage guard for Development tier limits.
 * Persists daily counters in MongoDB (`linkedin_api_usage`) with atomic increments:
 * - One app-wide counter per UTC day (500/24h) — note: with one shared LinkedIn app,
 *   all workspaces share this app-wide daily budget on the Development tier.
 * - One per-workspace/connection counter per UTC day (100/24h).
 */

// TODO: Increase both limits when moving from Development tier to Standard tier.
export const COMMUNITY_DAILY_API_LIMIT = 500;
export const COMMUNITY_MEMBER_DAILY_API_LIMIT = 100;
export const COMMUNITY_WARNING_THRESHOLD_PCT = 80;
export const COMMUNITY_BLOCK_NON_ESSENTIAL_PCT = 95;

export interface CommunityApiUsageSnapshot {
  utcDate: string;
  callsToday: number;
  appCallsToday: number;
  memberCallsToday: number;
  callsSinceStart: number;
  dailyLimit: number;
  appDailyLimit: number;
  memberDailyLimit: number;
  effectiveLimit: number;
  warningThresholdPct: number;
  blockNonEssentialPct: number;
  warning: boolean;
  nonEssentialBlocked: boolean;
}

function currentUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildUsageSnapshot(params: {
  utcDate: string;
  appCallsToday: number;
  memberCallsToday: number;
  hasWorkspaceScope: boolean;
  appDailyLimit?: number;
  memberDailyLimit?: number;
}): CommunityApiUsageSnapshot {
  const appDailyLimit = params.appDailyLimit ?? COMMUNITY_DAILY_API_LIMIT;
  const memberDailyLimit =
    params.memberDailyLimit ?? COMMUNITY_MEMBER_DAILY_API_LIMIT;
  const effectiveLimit = params.hasWorkspaceScope
    ? Math.min(appDailyLimit, memberDailyLimit)
    : appDailyLimit;

  const appWarnAt = Math.floor(
    (appDailyLimit * COMMUNITY_WARNING_THRESHOLD_PCT) / 100
  );
  const appBlockAt = Math.floor(
    (appDailyLimit * COMMUNITY_BLOCK_NON_ESSENTIAL_PCT) / 100
  );
  const memberWarnAt = Math.floor(
    (memberDailyLimit * COMMUNITY_WARNING_THRESHOLD_PCT) / 100
  );
  const memberBlockAt = Math.floor(
    (memberDailyLimit * COMMUNITY_BLOCK_NON_ESSENTIAL_PCT) / 100
  );

  const warning =
    params.appCallsToday >= appWarnAt ||
    (params.hasWorkspaceScope && params.memberCallsToday >= memberWarnAt);
  const nonEssentialBlocked =
    params.appCallsToday >= appBlockAt ||
    (params.hasWorkspaceScope && params.memberCallsToday >= memberBlockAt);

  return {
    utcDate: params.utcDate,
    callsToday: params.hasWorkspaceScope
      ? params.memberCallsToday
      : params.appCallsToday,
    appCallsToday: params.appCallsToday,
    memberCallsToday: params.memberCallsToday,
    callsSinceStart: params.appCallsToday,
    dailyLimit: effectiveLimit,
    appDailyLimit,
    memberDailyLimit,
    effectiveLimit,
    warningThresholdPct: COMMUNITY_WARNING_THRESHOLD_PCT,
    blockNonEssentialPct: COMMUNITY_BLOCK_NON_ESSENTIAL_PCT,
    warning,
    nonEssentialBlocked,
  };
}

/**
 * Atomically reads today's persisted LinkedIn API usage counters from MongoDB.
 */
export async function getPersistedUsageSnapshot(
  workspaceId?: string,
  appKey: LinkedInAppKey = "community"
): Promise<CommunityApiUsageSnapshot> {
  const utcDate = currentUtcDate();
  const { linkedinApiUsage } = await getLinkedInCollections();

  const [appDoc, connDoc] = await Promise.all([
    linkedinApiUsage.findOne({
      utcDate,
      appKey,
      scope: "app",
      connectionId: "app",
    }),
    workspaceId
      ? linkedinApiUsage.findOne({
          utcDate,
          appKey,
          scope: "connection",
          connectionId: workspaceId,
        })
      : Promise.resolve(null),
  ]);

  return buildUsageSnapshot({
    utcDate,
    appCallsToday: appDoc?.count ?? 0,
    memberCallsToday: connDoc?.count ?? 0,
    hasWorkspaceScope: Boolean(workspaceId),
  });
}

/**
 * Atomically increments both app-wide and per-workspace LinkedIn API usage counters in MongoDB.
 */
export async function recordPersistedUsageCall(
  workspaceId?: string,
  appKey: LinkedInAppKey = "community"
): Promise<CommunityApiUsageSnapshot> {
  const utcDate = currentUtcDate();
  const now = new Date();
  const { linkedinApiUsage } = await getLinkedInCollections();

  const [appDoc, connDoc] = await Promise.all([
    linkedinApiUsage.findOneAndUpdate(
      { utcDate, appKey, scope: "app", connectionId: "app" },
      { $inc: { count: 1 }, $set: { updatedAt: now } },
      { upsert: true, returnDocument: "after" }
    ),
    workspaceId
      ? linkedinApiUsage.findOneAndUpdate(
          { utcDate, appKey, scope: "connection", connectionId: workspaceId },
          { $inc: { count: 1 }, $set: { updatedAt: now } },
          { upsert: true, returnDocument: "after" }
        )
      : Promise.resolve(null),
  ]);

  return buildUsageSnapshot({
    utcDate,
    appCallsToday: appDoc?.count ?? 1,
    memberCallsToday: connDoc?.count ?? (workspaceId ? 1 : 0),
    hasWorkspaceScope: Boolean(workspaceId),
  });
}

export async function canMakeNonEssentialPersistedCall(
  workspaceId?: string,
  appKey: LinkedInAppKey = "community"
): Promise<boolean> {
  const snap = await getPersistedUsageSnapshot(workspaceId, appKey);
  return !snap.nonEssentialBlocked;
}

/**
 * In-memory usage tracker helper kept for unit tests and injected mocks.
 */
export function createCommunityUsageTracker(
  appDailyLimit: number = COMMUNITY_DAILY_API_LIMIT,
  memberDailyLimit: number = COMMUNITY_MEMBER_DAILY_API_LIMIT
) {
  let utcDate = currentUtcDate();
  let appCallsToday = 0;
  let callsSinceStart = 0;
  const memberCallsByWorkspace = new Map<string, number>();

  function rollDayIfNeeded() {
    const today = currentUtcDate();
    if (today !== utcDate) {
      utcDate = today;
      appCallsToday = 0;
      memberCallsByWorkspace.clear();
    }
  }

  return {
    getSnapshot(workspaceId?: string): CommunityApiUsageSnapshot {
      rollDayIfNeeded();
      const memberCallsToday = workspaceId
        ? memberCallsByWorkspace.get(workspaceId) ?? 0
        : 0;
      const snap = buildUsageSnapshot({
        utcDate,
        appCallsToday,
        memberCallsToday,
        hasWorkspaceScope: Boolean(workspaceId),
        appDailyLimit,
        memberDailyLimit,
      });
      return { ...snap, callsSinceStart };
    },

    canMakeNonEssentialCall(workspaceId?: string): boolean {
      return !this.getSnapshot(workspaceId).nonEssentialBlocked;
    },

    recordCall(workspaceId?: string): CommunityApiUsageSnapshot {
      rollDayIfNeeded();
      appCallsToday += 1;
      callsSinceStart += 1;
      if (workspaceId) {
        memberCallsByWorkspace.set(
          workspaceId,
          (memberCallsByWorkspace.get(workspaceId) ?? 0) + 1
        );
      }
      return this.getSnapshot(workspaceId);
    },

    resetForTests() {
      utcDate = currentUtcDate();
      appCallsToday = 0;
      callsSinceStart = 0;
      memberCallsByWorkspace.clear();
    },
  };
}

export const mongoCommunityUsageTracker = {
  getSnapshot: (workspaceId?: string) => getPersistedUsageSnapshot(workspaceId, "community"),
  canMakeNonEssentialCall: (workspaceId?: string) =>
    canMakeNonEssentialPersistedCall(workspaceId, "community"),
  recordCall: (workspaceId?: string) => recordPersistedUsageCall(workspaceId, "community"),
};

export const communityUsageTracker = createCommunityUsageTracker();
