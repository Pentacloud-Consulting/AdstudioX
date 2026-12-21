"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Send,
} from "lucide-react";
import ChannelTabBar, {
  type ActiveChannelFilter,
  type ChannelConnectionFlags,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";
import ApprovalQueueCard from "./ApprovalQueueCard";

interface CalendarEventItem {
  id: string;
  title: string;
  channel: "facebook" | "instagram" | "linkedin";
  status: "active" | "inactive" | "scheduled" | "completed";
  source: "campaign" | "scheduled_post" | "published";
  startDate: string;
  endDate: string;
  accountName?: string;
}

interface CampaignCalendarPageProps {
  connected?: ChannelConnectionFlags;
  onOpenPublisher?: () => void;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const CHANNEL_BADGE: Record<
  CalendarEventItem["channel"],
  { short: string; label: string; bg: string }
> = {
  facebook: { short: "f", label: "Facebook", bg: "bg-[#1877F2] text-white" },
  instagram: {
    short: "IG",
    label: "Instagram",
    bg: "bg-gradient-to-tr from-[#FD5949] via-[#D6249F] to-[#285AEB] text-white",
  },
  linkedin: { short: "in", label: "LinkedIn", bg: "bg-[#0A66C2] text-white" },
};

export default function CampaignCalendarPage({
  connected,
  onOpenPublisher,
}: CampaignCalendarPageProps) {
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [channel, setChannel] = useState<ActiveChannelFilter>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive" | "scheduled"
  >("all");
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ channel, status: statusFilter });
      const res = await fetch(`/api/campaigns/calendar?${qs.toString()}`, {
        cache: "no-store",
      });
      const text = await res.text();
      const data = (text ? JSON.parse(text) : {}) as {
        ok?: boolean;
        events?: CalendarEventItem[];
      };
      if (res.ok && data.ok) {
        setEvents(data.events ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [channel, statusFilter]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const buildDays = (): Date[] => {
    if (viewMode === "week") {
      const start = new Date(cursorDate);
      start.setDate(start.getDate() - start.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  };

  const days = buildDays();

  const stepCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === "week") {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setCursorDate(next);
  };

  const eventsForDay = (day: Date) => {
    const iso = toLocalDateKey(day);
    return events.filter((ev) => {
      const s = ev.startDate.slice(0, 10);
      const e = ev.endDate.slice(0, 10) || s;
      return iso >= s && iso <= e;
    });
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
            <CalendarDays className="w-3 h-3" />
            Campaign Timeline
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Campaign Calendar
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Monthly &amp; weekly schedule across Active, Inactive, and Scheduled campaigns and posts.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPublisher}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Schedule Post
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChannelTabBar
          value={channel}
          onChange={setChannel}
          connected={connected}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["all", "active", "inactive", "scheduled"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl border font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? "bg-[#EA580C] text-white border-[#EA580C]"
                  : "bg-[#FFFBF7] text-stone-600 border-orange-200"
              }`}
            >
              {st}
            </button>
          ))}

          <div className="flex items-center rounded-xl border border-orange-200 bg-[#FFFBF7] p-0.5">
            {(["month", "week"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1 rounded-lg font-semibold capitalize cursor-pointer ${
                  viewMode === m ? "bg-white text-[#EA580C] shadow-xs" : "text-stone-500"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#141210]">
          {cursorDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepCursor(-1)}
            aria-label="Previous period"
            className="p-2 rounded-xl border border-orange-200 bg-[#FFFBF7] hover:border-[#EA580C] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="px-3 py-1.5 rounded-xl border border-orange-200 bg-[#FFFBF7] text-xs font-semibold cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepCursor(1)}
            aria-label="Next period"
            className="p-2 rounded-xl border border-orange-200 bg-[#FFFBF7] hover:border-[#EA580C] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          Loading timeline...
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              className="text-center text-[11px] font-semibold text-stone-400 pb-1"
            >
              {d}
            </div>
          ))}

          {days.map((day) => {
            const dayEvents = eventsForDay(day);
            const isCurrentMonth =
              viewMode === "week" || day.getMonth() === month;
            const isToday = toLocalDateKey(day) === toLocalDateKey(new Date());

            return (
              <div
                key={day.toISOString()}
                className={`min-h-[96px] rounded-xl border p-2 flex flex-col gap-1 ${
                  isToday
                    ? "border-[#EA580C] bg-[#FFF9F4]"
                    : isCurrentMonth
                      ? "border-orange-100 bg-[#FFFBF7]"
                      : "border-stone-100 bg-stone-50/50 opacity-60"
                }`}
              >
                <span
                  className={`text-[11px] font-semibold ${
                    isToday ? "text-[#EA580C]" : "text-stone-600"
                  }`}
                >
                  {day.getDate()}
                </span>

                <div className="space-y-1 overflow-y-auto max-h-[68px]">
                  {dayEvents.map((ev) => {
                    const badge = CHANNEL_BADGE[ev.channel] ?? CHANNEL_BADGE.facebook;
                    return (
                      <div
                        key={`${toLocalDateKey(day)}-${ev.id}`}
                        title={`${ev.title} · ${badge.label} (${ev.status})`}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium border flex items-center gap-1.5 ${
                          ev.status === "active"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : ev.status === "scheduled"
                              ? "bg-orange-50 text-[#EA580C] border-orange-200"
                              : "bg-stone-100 text-stone-600 border-stone-200"
                        }`}
                      >
                        <span
                          aria-label={badge.label}
                          className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded text-[8px] font-bold shrink-0 ${badge.bg}`}
                        >
                          {badge.short}
                        </span>
                        <span className="truncate">{ev.title}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ApprovalQueueCard />
    </section>
  );
}

