"use client";

import React from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-8 text-center space-y-2.5">
      <p className="text-sm font-semibold text-[#141210]">{title}</p>
      <p className="text-xs text-stone-500 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm cursor-pointer mt-1"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

