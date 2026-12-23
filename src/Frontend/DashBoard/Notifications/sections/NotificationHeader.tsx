"use client";

import React from "react";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";

interface NotificationHeaderProps {
  unreadCount: number;
  refreshing: boolean;
  onRefresh: () => void;
  onMarkAllRead: () => void;
}

export default function NotificationHeader({
  unreadCount,
  refreshing,
  onRefresh,
  onMarkAllRead,
}: NotificationHeaderProps): React.ReactElement {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
      <div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
          <Bell className="w-3 h-3" />
          Activity &amp; Alerts
        </span>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Notifications
          </h1>
          {unreadCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-[#EA580C] px-2.5 py-0.5 text-xs font-bold text-white">
              {unreadCount} unread
            </span>
          )}
        </div>
        <p className="text-sm text-stone-500 mt-1">
          Live updates for published posts, comments, likes, messages, and approvals across Facebook, Instagram, and LinkedIn.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-orange-50 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5 text-[#EA580C]" />
            Mark all read
          </button>
        )}
        <button
          type="button"
          disabled={refreshing}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Syncing..." : "Refresh"}
        </button>
      </div>
    </div>
  );
}

