import { ObjectId } from "mongodb";
import { getCollections, type SocialPlatform } from "@/Backend/DB/models";
import { isPlatformMongoConfigured } from "@/Backend/DB/mongodb";

export type BestTimeChannel = "all" | "facebook" | "instagram" | "linkedin";

export interface BestTimeSlot {
  id: string;
  channel: BestTimeChannel;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  hour: number; // 0..23
  dayLabel: string;
  timeLabel: string;
  localDate: string; // YYYY-MM-DD (next upcoming occurrence)
  localTime: string; // HH:mm
  score: number; // 0..100
  reason: string;
  source: "workspace_history" | "industry_baseline";
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const CHANNEL_BASELINES: Record<
  BestTimeChannel,
  Array<{ dayOfWeek: number; hour: number; score: number; reason: string }>
> = {
  all: [
    { dayOfWeek: 2, hour: 10, score: 94, reason: "Peak mid-morning cross-channel engagement" },
    { dayOfWeek: 3, hour: 11, score: 91, reason: "High mid-week feed discovery window" },
    { dayOfWeek: 4, hour: 14, score: 88, reason: "Strong afternoon interaction & click-through" },
    { dayOfWeek: 5, hour: 10, score: 85, reason: "Consistent pre-weekend reach window" },
  ],
  instagram: [
    { dayOfWeek: 2, hour: 11, score: 95, reason: "Peak Instagram Reels & carousel discovery" },
    { dayOfWeek: 4, hour: 19, score: 92, reason: "High evening mobile scroll activity" },
    { dayOfWeek: 6, hour: 10, score: 89, reason: "Strong weekend morning engagement" },
    { dayOfWeek: 3, hour: 13, score: 86, reason: "Mid-day break high save/share rate" },
  ],
  facebook: [
    { dayOfWeek: 3, hour: 10, score: 93, reason: "Peak Facebook Page feed & link clicks" },
    { dayOfWeek: 4, hour: 13, score: 90, reason: "Strong afternoon Page comments & shares" },
    { dayOfWeek: 2, hour: 9, score: 87, reason: "Morning commute & desk check-in peak" },
    { dayOfWeek: 5, hour: 11, score: 84, reason: "Steady Friday pre-lunch engagement" },
  ],
  linkedin: [
    { dayOfWeek: 2, hour: 9, score: 96, reason: "Top B2B Tuesday morning LinkedIn window" },
    { dayOfWeek: 3, hour: 10, score: 93, reason: "Peak mid-week professional feed velocity" },
    { dayOfWeek: 4, hour: 8, score: 90, reason: "Early workday decision-maker visibility" },
    { dayOfWeek: 2, hour: 12, score: 87, reason: "Mid-day professional reading & comments" },
  ],
};

function formatTime12h(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${period}`;
}

function getNextDateForSlot(
  dayOfWeek: number,
  hour: number,
  timezone: string
): { localDate: string; localTime: string } {
  const now = new Date();
  const safeTz = timezone || "UTC";

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: safeTz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "2-digit",
        hour12: false,
      }).formatToParts(candidate);

      const map = new Map(parts.map((p) => [p.type, p.value]));
      const wk = map.get("weekday") ?? "";
      const currentDow = DAY_NAMES.findIndex((d) =>
        wk.toLowerCase().startsWith(d.toLowerCase())
      );
      const currentHour = Number(map.get("hour") ?? "0");
      const year = map.get("year") ?? "2026";
      const month = map.get("month") ?? "01";
      const day = map.get("day") ?? "01";

      if (currentDow === dayOfWeek) {
        if (offset === 0 && currentHour >= hour) {
          continue;
        }
        return {
          localDate: `${year}-${month}-${day}`,
          localTime: `${String(hour).padStart(2, "0")}:00`,
        };
      }
    } catch {
      break;
    }
  }

  const fallback = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return {
    localDate: fallback.toISOString().slice(0, 10),
    localTime: `${String(hour).padStart(2, "0")}:00`,
  };
}

export async function getBestTimeToPostSuggestions(params: {
  workspaceId: string;
  channel?: BestTimeChannel;
  timezone?: string;
}): Promise<{
  channel: BestTimeChannel;
  timezone: string;
  historyCount: number;
  suggestions: BestTimeSlot[];
}> {
  const channel: BestTimeChannel = params.channel ?? "all";
  const timezone = params.timezone?.trim() || "UTC";
  const historyBuckets = new Map<string, number>();
  let historyCount = 0;

  if (isPlatformMongoConfigured() && ObjectId.isValid(params.workspaceId)) {
    try {
      const { publishRecords } = await getCollections();
      const wsId = new ObjectId(params.workspaceId);
      const platformFilter: Partial<Record<"platform", SocialPlatform>> =
        channel === "facebook" || channel === "instagram"
          ? { platform: channel }
          : {};

      const records = await publishRecords
        .find({
          workspaceId: wsId,
          status: "published",
          ...platformFilter,
        })
        .sort({ publishedAt: -1 })
        .limit(100)
        .toArray();

      for (const rec of records) {
        const dt = rec.publishedAt ?? rec.createdAt;
        if (!dt) continue;
        historyCount += 1;
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: timezone,
          weekday: "short",
          hour: "2-digit",
          hour12: false,
        }).formatToParts(dt);
        const wk = parts.find((p) => p.type === "weekday")?.value ?? "Tue";
        const dow = Math.max(
          0,
          DAY_NAMES.findIndex((d) => wk.toLowerCase().startsWith(d.toLowerCase()))
        );
        const hr = Number(parts.find((p) => p.type === "hour")?.value ?? "10") % 24;
        const key = `${dow}:${hr}`;
        historyBuckets.set(key, (historyBuckets.get(key) ?? 0) + 1);
      }
    } catch {
      // Fall back to baseline cleanly
    }
  }

  const baselines = CHANNEL_BASELINES[channel] ?? CHANNEL_BASELINES.all;
  const combined = new Map<
    string,
    {
      dayOfWeek: number;
      hour: number;
      score: number;
      reason: string;
      source: "workspace_history" | "industry_baseline";
    }
  >();

  for (const base of baselines) {
    const key = `${base.dayOfWeek}:${base.hour}`;
    combined.set(key, { ...base, source: "industry_baseline" });
  }

  for (const [key, count] of historyBuckets.entries()) {
    const [dowStr, hrStr] = key.split(":");
    const dayOfWeek = Number(dowStr);
    const hour = Number(hrStr);
    const existing = combined.get(key);
    const boostedScore = Math.min(99, (existing?.score ?? 82) + count * 4);
    combined.set(key, {
      dayOfWeek,
      hour,
      score: boostedScore,
      reason: `Backed by ${count} successful workspace post(s) at this slot`,
      source: "workspace_history",
    });
  }

  const topSlots = Array.from(combined.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((slot) => {
      const next = getNextDateForSlot(slot.dayOfWeek, slot.hour, timezone);
      return {
        id: `${channel}-${slot.dayOfWeek}-${slot.hour}`,
        channel,
        dayOfWeek: slot.dayOfWeek,
        hour: slot.hour,
        dayLabel: DAY_NAMES[slot.dayOfWeek] ?? "Tue",
        timeLabel: formatTime12h(slot.hour),
        localDate: next.localDate,
        localTime: next.localTime,
        score: slot.score,
        reason: slot.reason,
        source: slot.source,
      };
    });

  return {
    channel,
    timezone,
    historyCount,
    suggestions: topSlots,
  };
}

