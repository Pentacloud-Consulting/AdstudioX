"use client";

import React, { useMemo, useState } from "react";
import { NOTIFICATION_FILTERS, type NotificationFilterId } from "./constants";
import { useNotifications } from "./hooks/useNotifications";
import NotificationChannelBar from "./sections/NotificationChannelBar";
import NotificationFilters from "./sections/NotificationFilters";
import NotificationHeader from "./sections/NotificationHeader";
import NotificationList from "./sections/NotificationList";

export default function NotificationsPage(): React.ReactElement {
  const {
    feed,
    loading,
    refreshing,
    error,
    now,
    handleRefresh,
    handleMarkRead,
    handleMarkAllRead,
  } = useNotifications();
  const [activeFilter, setActiveFilter] = useState<NotificationFilterId>("all");

  const filteredItems = useMemo(() => {
    const def = NOTIFICATION_FILTERS.find((f) => f.id === activeFilter);
    return def ? feed.items.filter(def.match) : feed.items;
  }, [feed.items, activeFilter]);

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <NotificationHeader
        unreadCount={feed.unreadCount}
        refreshing={refreshing}
        onRefresh={() => void handleRefresh()}
        onMarkAllRead={() => void handleMarkAllRead()}
      />

      <NotificationChannelBar
        channels={feed.channels}
        warnings={feed.warnings}
        now={now}
      />

      <NotificationFilters
        activeFilter={activeFilter}
        items={feed.items}
        onChange={setActiveFilter}
      />

      <NotificationList
        items={filteredItems}
        loading={loading}
        error={error}
        now={now}
        onMarkRead={(id) => void handleMarkRead(id)}
      />
    </section>
  );
}

