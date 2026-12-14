/**
 * In-memory LinkedIn Community API usage guard for Development tier limits.
 * Tracks both per-app (500/24h) and per-member/AdStudioX-client (100/24h)
 * per UTC day. Non-persistent and stores no LinkedIn member data.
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

export function createCommunityUsageTracker(
  appDailyLimit: number = COMMUNITY_DAILY_API_LIMIT,
  memberDailyLimit: number = COMMUNITY_MEMBER_DAILY_API_LIMIT
) {
  let utcDate = currentUtcDate();
  let appCallsToday = 0;
  let callsSinceStart = 0;
  const memberCallsByClient = new Map<string, number>();

  function rollDayIfNeeded() {
    const today = currentUtcDate();
    if (today !== utcDate) {
      utcDate = today;
      appCallsToday = 0;
      memberCallsByClient.clear();
    }
  }

  return {
    getSnapshot(clientId?: string): CommunityApiUsageSnapshot {
      rollDayIfNeeded();
      const memberCallsToday = clientId
        ? memberCallsByClient.get(clientId) ?? 0
        : 0;
      const effectiveLimit = clientId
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
        appCallsToday >= appWarnAt ||
        (Boolean(clientId) && memberCallsToday >= memberWarnAt);
      const nonEssentialBlocked =
        appCallsToday >= appBlockAt ||
        (Boolean(clientId) && memberCallsToday >= memberBlockAt);

      return {
        utcDate,
        callsToday: clientId ? memberCallsToday : appCallsToday,
        appCallsToday,
        memberCallsToday,
        callsSinceStart,
        dailyLimit: effectiveLimit,
        appDailyLimit,
        memberDailyLimit,
        effectiveLimit,
        warningThresholdPct: COMMUNITY_WARNING_THRESHOLD_PCT,
        blockNonEssentialPct: COMMUNITY_BLOCK_NON_ESSENTIAL_PCT,
        warning,
        nonEssentialBlocked,
      };
    },

    canMakeNonEssentialCall(clientId?: string): boolean {
      return !this.getSnapshot(clientId).nonEssentialBlocked;
    },

    recordCall(clientId?: string): CommunityApiUsageSnapshot {
      rollDayIfNeeded();
      appCallsToday += 1;
      callsSinceStart += 1;
      if (clientId) {
        memberCallsByClient.set(
          clientId,
          (memberCallsByClient.get(clientId) ?? 0) + 1
        );
      }
      return this.getSnapshot(clientId);
    },

    resetForTests() {
      utcDate = currentUtcDate();
      appCallsToday = 0;
      callsSinceStart = 0;
      memberCallsByClient.clear();
    },
  };
}

export const communityUsageTracker = createCommunityUsageTracker();
