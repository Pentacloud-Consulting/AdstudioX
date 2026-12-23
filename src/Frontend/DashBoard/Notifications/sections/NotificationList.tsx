"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { BellOff, Check, Loader2 } from "lucide-react";
import type { NotificationItem } from "@/Backend/Notifications/types";
import { KIND_ICON, PLATFORM_META, timeAgo } from "../constants";

interface NotificationListProps {
  items: NotificationItem[];
  loading: boolean;
  error: string | null;
  now: number;
  onMarkRead: (id: string) => void;
}

export default function NotificationList({
  items,
  loading,
  error,
  now,
  onMarkRead,
}: NotificationListProps): React.ReactElement {
  const router = useRouter();

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        <span>Loading notifications...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-6 text-center text-xs text-red-700">
        {error}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-orange-200 bg-[#FFFBF7] px-6 py-12 text-center space-y-2">
        <BellOff className="w-8 h-8 text-orange-300 mx-auto" />
        <p className="text-sm font-semibold text-[#141210]">
          No notifications here yet
        </p>
        <p className="text-xs text-stone-500">
          When posts publish or new comments, likes, and messages arrive, they will appear right here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind];
        const platform = PLATFORM_META[item.platform];
        return (
          <div
            key={item.id}
            onClick={() => {
              if (!item.read) onMarkRead(item.id);
              if (item.href) router.push(item.href);
            }}
            className={`group flex items-start gap-3.5 rounded-2xl border p-4 transition-all cursor-pointer ${
              item.read
                ? "border-orange-100 bg-white hover:bg-[#FFFBF7]"
                : "border-orange-200 bg-[#FFF9F4] hover:bg-orange-50/70"
            }`}
          >
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-orange-200/70 bg-white shrink-0"
              style={{ color: platform.color }}
            >
              <Icon className="w-4 h-4" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#141210]">
                  {item.title}
                </p>
                <span className="text-[11px] text-stone-400 shrink-0">
                  {timeAgo(item.occurredAt, now)}
                </span>
              </div>
              {item.detail && (
                <p className="text-xs text-stone-600 leading-relaxed line-clamp-2">
                  {item.detail}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                <span
                  className="font-semibold"
                  style={{ color: platform.color }}
                >
                  {platform.label}
                </span>
                {item.accountName && (
                  <span className="text-stone-400">· {item.accountName}</span>
                )}
                {!item.read && (
                  <span className="inline-flex h-2 w-2 rounded-full bg-[#EA580C]" />
                )}
              </div>
            </div>

            {!item.read && (
              <button
                type="button"
                title="Mark as read"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkRead(item.id);
                }}
                className="rounded-lg border border-orange-200 bg-white p-1.5 text-stone-400 hover:text-[#EA580C] hover:bg-orange-50 cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

