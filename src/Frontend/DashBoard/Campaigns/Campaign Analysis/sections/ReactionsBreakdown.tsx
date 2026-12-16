"use client";

import React from "react";
import type { FacebookReactionsBreakdown } from "../types/analysis.types";

interface ReactionsBreakdownProps {
  reactions?: FacebookReactionsBreakdown;
}

export default function ReactionsBreakdown({
  reactions,
}: ReactionsBreakdownProps) {
  if (!reactions) return null;

  const items = [
    { key: "like", label: "Like", emoji: "👍", val: reactions.like },
    { key: "love", label: "Love", emoji: "❤️", val: reactions.love },
    { key: "haha", label: "Haha", emoji: "😆", val: reactions.haha },
    { key: "wow", label: "Wow", emoji: "😮", val: reactions.wow },
    { key: "sad", label: "Sad", emoji: "😢", val: reactions.sad },
    { key: "angry", label: "Angry", emoji: "😡", val: reactions.angry },
  ];

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-[#141210]">
          Facebook Reactions Breakdown
        </h2>
        <p className="text-[11px] text-stone-500">
          Reaction counts across campaign posts (Sad &amp; Angry act as negative reaction signals).
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {items.map((item) => (
          <div
            key={item.key}
            className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 flex items-center justify-between"
          >
            <span className="text-xs font-medium text-stone-600 flex items-center gap-1.5">
              <span>{item.emoji}</span>
              <span>{item.label}</span>
            </span>
            <strong className="text-sm font-bold text-[#141210] tabular-nums">
              {item.val}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

