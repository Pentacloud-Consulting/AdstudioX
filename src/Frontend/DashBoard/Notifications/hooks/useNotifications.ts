"use client";

import { useCallback, useEffect, useState } from "react";
import type { NotificationFeed } from "@/Backend/Notifications/types";
import {
  FEED_POLL_MS,
  SYNC_POLL_MS,
  postNotificationAction,
} from "../constants";

const EMPTY_FEED: NotificationFeed = {
  items: [],
  unreadCount: 0,
  channels: [],
  warnings: [],
};

export function useNotifications() {
  const [feed, setFeed] = useState<NotificationFeed>(EMPTY_FEED);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) {
        setError("Could not load notifications.");
        return;
      }
      const data = (await res.json()) as NotificationFeed & { ok?: boolean };
      setFeed({
        items: Array.isArray(data.items) ? data.items : [],
        unreadCount: Number(data.unreadCount) || 0,
        channels: Array.isArray(data.channels) ? data.channels : [],
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
      });
      setError(null);
      setNow(Date.now());
    } catch {
      setError("Network error loading notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = () => {
      fetch("/api/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: (NotificationFeed & { ok?: boolean }) | null) => {
          if (!active) return;
          if (!data) {
            setError("Could not load notifications.");
            return;
          }
          setFeed({
            items: Array.isArray(data.items) ? data.items : [],
            unreadCount: Number(data.unreadCount) || 0,
            channels: Array.isArray(data.channels) ? data.channels : [],
            warnings: Array.isArray(data.warnings) ? data.warnings : [],
          });
          setError(null);
          setNow(Date.now());
        })
        .catch(() => {
          if (active) setError("Network error loading notifications.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    run();
    const feedTimer = window.setInterval(run, FEED_POLL_MS);
    const syncTimer = window.setInterval(() => {
      void postNotificationAction({ action: "sync" }).then((ok) => {
        if (ok && active) run();
      });
    }, SYNC_POLL_MS);

    return () => {
      active = false;
      window.clearInterval(feedTimer);
      window.clearInterval(syncTimer);
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await postNotificationAction({ action: "sync", force: true });
    await loadFeed();
    setRefreshing(false);
  }, [loadFeed]);

  const handleMarkRead = useCallback(async (id: string) => {
    setFeed((prev) => {
      const target = prev.items.find((i) => i.id === id);
      if (!target || target.read) return prev;
      return {
        ...prev,
        items: prev.items.map((i) => (i.id === id ? { ...i, read: true } : i)),
        unreadCount: Math.max(0, prev.unreadCount - 1),
      };
    });
    await postNotificationAction({ action: "read", ids: [id] });
    window.dispatchEvent(new Event("adstudiox:notifications-changed"));
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    setFeed((prev) => ({
      ...prev,
      items: prev.items.map((i) => ({ ...i, read: true })),
      unreadCount: 0,
    }));
    await postNotificationAction({ action: "read_all" });
    window.dispatchEvent(new Event("adstudiox:notifications-changed"));
  }, []);

  return {
    feed,
    loading,
    refreshing,
    error,
    now,
    handleRefresh,
    handleMarkRead,
    handleMarkAllRead,
  };
}

