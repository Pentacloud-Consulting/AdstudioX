"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  ClipboardCheck,
  Heart,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
} from "lucide-react";
import type {
  ChannelHealth,
  NotificationChannelStatus,
  NotificationFeed,
  NotificationItem,
  NotificationKind,
  NotificationPlatform,
} from "@/Backend/Notifications/types";

const FEED_POLL_MS = 60 * 1000;
/** The server decides if a check is really due, so asking this often is safe. */
const SYNC_POLL_MS = 5 * 60 * 1000;

const PLATFORM: Record<NotificationPlatform, { label: string; color: string }> = {
  facebook: { label: "Facebook", color: "#1877F2" },
  instagram: { label: "Instagram", color: "#E1306C" },
  linkedin: { label: "LinkedIn", color: "#0A66C2" },
  workspace: { label: "Workspace", color: "#EA580C" },
};

const KIND_ICON: Record<
  NotificationKind,
  React.ComponentType<{ className?: string }>
> = {
  post_published: Send,
  post_failed: AlertTriangle,
  comment: MessageCircle,
  message: Mail,
  reaction: Heart,
  approval: ClipboardCheck,
};

const HEALTH: Record<ChannelHealth, { label: string; dot: string }> = {
  connected: { label: "Connected", dot: "bg-emerald-500" },
  needs_reconnect: { label: "Reconnect", dot: "bg-red-500" },
  not_connected: { label: "Not connected", dot: "bg-stone-300" },
  unknown: { label: "Unknown", dot: "bg-stone-300" },
};

type FilterId = "all" | "unread" | "posts" | "comments" | "likes" | "messages";

const FILTERS: Array<{
  id: FilterId;
  label: string;
  match: (item: NotificationItem) => boolean;
}> = [
  { id: "all", label: "All", match: () => true },
  { id: "unread", label: "Unread", match: (i) => !i.read },
  {
    id: "posts",
    label: "Posts",
    match: (i) =>
      i.kind === "post_published" ||
      i.kind === "post_failed" ||
      i.kind === "approval",
  },
  { id: "comments", label: "Comments", match: (i) => i.kind === "comment" },
  { id: "likes", label: "Likes", match: (i) => i.kind === "reaction" },
  { id: "messages", label: "Messages", match: (i) => i.kind === "message" },
];

export function timeAgo(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function channelTitle(c: NotificationChannelStatus, now: number): string {
  const parts = [`${PLATFORM[c.platform].label}: ${HEALTH[c.health].label}`];
  if (c.health !== "not_connected") {
    parts.push(
      c.lastCheckedAt
        ? `Last checked ${timeAgo(c.lastCheckedAt, now).toLowerCase()}`
        : "Not checked yet"
    );
  }
  return parts.join(". ");
}

async function postAction(body: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface NotificationCenterProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function NotificationCenter({
  open,
  onOpenChange,
}: NotificationCenterProps) {
  const router = useRouter();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterId>("all");
  const [now, setNow] = useState(0);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error("load_failed");
      const data = (await res.json()) as NotificationFeed;
      // A slower, older answer must not overwrite a newer one.
      if (requestId !== latestRequest.current) return;
      setFeed(data);
      setLoadFailed(false);
    } catch {
      if (requestId !== latestRequest.current) return;
      setLoadFailed(true);
    }
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const isVisible = () => document.visibilityState === "visible";
    const loadIfVisible = () => {
      if (isVisible()) void load();
    };
    const syncIfVisible = () => {
      if (isVisible()) void postAction({ action: "sync" }).then(loadIfVisible);
    };

    loadIfVisible();
    syncIfVisible();
    const feedTimer = setInterval(loadIfVisible, FEED_POLL_MS);
    const syncTimer = setInterval(syncIfVisible, SYNC_POLL_MS);
    window.addEventListener("adstudiox:inbox-changed", loadIfVisible);
    document.addEventListener("visibilitychange", loadIfVisible);
    return () => {
      clearInterval(feedTimer);
      clearInterval(syncTimer);
      window.removeEventListener("adstudiox:inbox-changed", loadIfVisible);
      document.removeEventListener("visibilitychange", loadIfVisible);
    };
  }, [load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setActionError(null);
    const ok = await postAction({ action: "sync", force: true });
    if (!ok) setActionError("Could not check for new activity. Try again.");
    await load();
    setRefreshing(false);
  };

  const handleReadAll = async () => {
    setActionError(null);
    const ok = await postAction({ action: "read_all" });
    if (!ok) setActionError("Could not mark these as read. Try again.");
    await load();
  };

  const handleOpenItem = (item: NotificationItem) => {
    onOpenChange(false);
    if (!item.read) {
      setFeed((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((i) =>
                i.id === item.id ? { ...i, read: true } : i
              ),
              unreadCount: Math.max(0, prev.unreadCount - 1),
            }
          : prev
      );
      void postAction({ action: "read", ids: [item.id] }).then(() => load());
    }
    router.push(item.href);
  };

  const unread = feed?.unreadCount ?? 0;
  const activeFilter = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];
  const items = (feed?.items ?? []).filter(activeFilter.match);
  const notices = (feed?.channels ?? []).filter((c) => c.notice);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setNow(Date.now());
          onOpenChange(!open);
        }}
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
        }
        aria-expanded={open}
        className="relative w-9 h-9 rounded-xl bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] flex items-center justify-center text-stone-600 hover:text-[#EA580C] transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <section
          aria-label="Notification center"
          className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px] rounded-2xl bg-white border border-orange-200/85 shadow-[0_20px_50px_-16px_rgba(234,88,12,0.2)] z-40"
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
            <h2 className="text-sm font-semibold text-[#141210]">
              Notifications
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleReadAll()}
                disabled={unread === 0}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#C2410C] hover:bg-[#FFF3E8] disabled:text-stone-400 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Check for new activity"
                title="Check for new activity"
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#EA580C] hover:bg-[#FFF3E8] cursor-pointer disabled:cursor-default"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          {feed && feed.channels.length > 0 && (
            <ul className="grid grid-cols-3 gap-1.5 px-4 pb-2.5">
              {feed.channels.map((c) => (
                <li
                  key={c.platform}
                  title={channelTitle(c, now)}
                  className="rounded-xl bg-[#FFF9F4] border border-orange-100 px-2.5 py-1.5 min-w-0"
                >
                  <span className="block text-[11px] font-semibold text-[#141210] truncate">
                    {PLATFORM[c.platform].label}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-stone-600">
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${HEALTH[c.health].dot}`}
                    />
                    <span className="truncate">{HEALTH[c.health].label}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div
            role="group"
            aria-label="Filter notifications"
            className="flex flex-wrap gap-1 px-4 pb-2.5 border-b border-orange-100"
          >
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? "bg-[#C2410C] text-white"
                    : "text-stone-600 hover:bg-[#FFF3E8]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
            {(actionError || (loadFailed && feed)) && (
              <p role="alert" className="px-2 py-1.5 text-[11px] text-red-700">
                {actionError ?? "Could not update. Showing the last list."}
              </p>
            )}
            {feed?.warnings.map((w) => (
              <p key={w} className="px-2 py-1 text-[11px] text-amber-800">
                {w}
              </p>
            ))}
            {notices.map((c) => (
              <p
                key={c.platform}
                className="px-2 py-1 text-[11px] text-amber-800"
              >
                {PLATFORM[c.platform].label}: {c.notice}
              </p>
            ))}

            {!feed ? (
              <p className="px-3 py-8 text-center text-xs text-stone-500">
                {loadFailed
                  ? "Could not load notifications. Press refresh to try again."
                  : "Loading notifications…"}
              </p>
            ) : items.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-stone-500">
                {filter === "all"
                  ? "Nothing yet. New posts, comments and likes will show here."
                  : filter === "unread"
                    ? "You have read everything."
                    : "Nothing here in the last 30 days."}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = KIND_ICON[item.kind];
                  const platform = PLATFORM[item.platform];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className={`w-full flex items-start gap-2.5 text-left rounded-xl px-2.5 py-2 transition-colors cursor-pointer hover:bg-[#FFF3E8] ${
                          item.read ? "" : "bg-[#FFF9F4]"
                        }`}
                      >
                        <span
                          style={{
                            color:
                              item.kind === "post_failed"
                                ? "#B91C1C"
                                : platform.color,
                          }}
                          className="mt-0.5 w-7 h-7 rounded-lg bg-white border border-orange-100 flex items-center justify-center shrink-0"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-xs text-[#141210] break-words ${
                              item.read ? "font-medium" : "font-semibold"
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.detail && (
                            <span className="block text-[11px] text-stone-600 truncate mt-0.5">
                              {item.detail}
                            </span>
                          )}
                          <span className="block text-[10px] text-stone-500 truncate mt-0.5">
                            {[
                              platform.label,
                              item.accountName,
                              timeAgo(item.occurredAt, now),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {!item.read && (
                          <span className="mt-1.5 w-2 h-2 rounded-full bg-[#EA580C] shrink-0">
                            <span className="sr-only">Unread</span>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
