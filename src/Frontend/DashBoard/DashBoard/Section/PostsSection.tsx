"use client";

import React from "react";
import { RefreshCw, Send } from "lucide-react";
import type { ActiveChannelFilter } from "@/Frontend/DashBoard/Components/ChannelTabBar";
import type { OverviewPublishBatch, OverviewScheduledPost } from "./types";

interface PostsSectionProps {
  selectedChannel: ActiveChannelFilter;
  publishedBatches: OverviewPublishBatch[];
  scheduledPosts: OverviewScheduledPost[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenPublisher: () => void;
}

interface UnifiedPostRow {
  id: string;
  channel: string;
  caption: string;
  time: string;
  status: string;
}

function matchesChannel(
  scope: string | undefined,
  selected: ActiveChannelFilter
): boolean {
  if (selected === "all") return true;
  if (selected === "linkedin") return false;
  if (!scope || scope === "both") return true;
  return scope === selected;
}

export default function PostsSection({
  selectedChannel,
  publishedBatches,
  scheduledPosts,
  loading,
  error,
  onRetry,
  onOpenPublisher,
}: PostsSectionProps) {
  const rows: UnifiedPostRow[] = [
    ...scheduledPosts
      .filter((p) => matchesChannel(p.platformScope, selectedChannel))
      .map((p) => ({
        id: `sched-${p.id}`,
        channel: p.platformScope || "Meta",
        caption: p.title || p.content || "(Media post)",
        time: p.scheduledFor,
        status: p.status || "scheduled",
      })),
    ...publishedBatches
      .filter((b) => matchesChannel(b.platformScope, selectedChannel))
      .map((b) => ({
        id: `pub-${b.id}`,
        channel: b.platformScope || "Meta",
        caption: b.title || b.content || "(Published post)",
        time: b.createdAt,
        status: b.status || "published",
      })),
  ]
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
    .slice(0, 8);

  return (
    <section
      aria-label="Posts"
      className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#141210]">
              Published &amp; Scheduled Posts
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Recent published posts and upcoming scheduled drops.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPublisher}
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Open Publisher →
        </button>
      </div>

      {error ? (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex items-center justify-between text-xs text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      ) : loading && rows.length === 0 ? (
        <div className="h-28 rounded-xl bg-[#FFFBF7] animate-pulse" />
      ) : rows.length === 0 ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
          No published or scheduled posts yet for this channel.
        </div>
      ) : (
        <div className="divide-y divide-orange-100">
          {rows.map((row) => (
            <div
              key={row.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#FFF4EA] border border-orange-200 text-[10px] font-semibold capitalize text-[#EA580C]">
                    {row.channel}
                  </span>
                  <span className="font-medium text-[#141210] truncate">
                    {row.caption}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-stone-400">
                  {new Date(row.time).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-semibold capitalize">
                  {row.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

