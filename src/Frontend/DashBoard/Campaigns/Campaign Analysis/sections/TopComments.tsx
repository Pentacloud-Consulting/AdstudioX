"use client";

import React from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import type { TopCommentSnippet } from "../types/analysis.types";

interface TopCommentsProps {
  topPositive: TopCommentSnippet[];
  topNegative: TopCommentSnippet[];
}

export default function TopComments({
  topPositive,
  topNegative,
}: TopCommentsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ThumbsUp className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-semibold text-[#141210]">
            Top Positive Comments (Redacted)
          </h3>
        </div>
        {topPositive.length === 0 ? (
          <p className="text-xs text-stone-400">
            No positive comment snippets in this range.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {topPositive.map((item, idx) => (
              <li
                key={`pos-${item.postId}-${idx}`}
                className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-3 text-[#141210]"
              >
                &ldquo;{item.text}&rdquo;
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ThumbsDown className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-semibold text-[#141210]">
            Top Negative Comments (Redacted)
          </h3>
        </div>
        {topNegative.length === 0 ? (
          <p className="text-xs text-stone-400">
            No negative comment snippets in this range.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {topNegative.map((item, idx) => (
              <li
                key={`neg-${item.postId}-${idx}`}
                className="rounded-xl bg-rose-50/50 border border-rose-100 p-3 text-[#141210]"
              >
                &ldquo;{item.text}&rdquo;
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

