"use client";

import React from "react";
import type { ConnectorStatus } from "../types/mongodb.types";

interface ConnectorHeaderProps {
  status: ConnectorStatus;
  loading: boolean;
}

const STATUS_CONFIG: Record<
  ConnectorStatus,
  { label: string; dot: string; text: string; bg: string }
> = {
  connected: {
    label: "Connected",
    dot: "bg-emerald-500",
    text: "text-emerald-700",
    bg: "bg-emerald-50 border-emerald-200",
  },
  error: {
    label: "Connection Error",
    dot: "bg-red-500",
    text: "text-red-700",
    bg: "bg-red-50 border-red-200",
  },
  disconnected: {
    label: "Not Connected",
    dot: "bg-stone-400",
    text: "text-stone-600",
    bg: "bg-stone-50 border-stone-200",
  },
};

export default function ConnectorHeader({
  status,
  loading,
}: ConnectorHeaderProps): React.ReactElement {
  const badge = STATUS_CONFIG[status] ?? STATUS_CONFIG.disconnected;

  return (
    <div className="flex flex-col gap-3 border-b border-stone-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-stone-900">
          MongoDB
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Stream post drafts, sentiment scores, and campaign reports directly to your cluster.
        </p>
      </div>

      <div
        className={`inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-xs font-medium sm:self-center ${badge.bg} ${badge.text}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
        <span>{loading ? "Checking..." : badge.label}</span>
      </div>
    </div>
  );
}
