"use client";

import React from "react";
import type { DriveConnectorStatus } from "../types/drive.types";

interface ConnectorHeaderProps {
  status: DriveConnectorStatus;
  loading: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  onBack?: () => void;
}

const STATUS_BADGE: Record<
  DriveConnectorStatus,
  { label: string; dot: string; pill: string }
> = {
  connected: {
    label: "Active Vault Link",
    dot: "bg-emerald-500 animate-pulse",
    pill: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
  },
  reauth_required: {
    label: "Re-auth Required",
    dot: "bg-amber-500",
    pill: "border-amber-200/80 bg-amber-50 text-amber-800",
  },
  error: {
    label: "Connection Error",
    dot: "bg-red-500",
    pill: "border-red-200/80 bg-red-50 text-red-700",
  },
  disconnected: {
    label: "Not Connected",
    dot: "bg-orange-400",
    pill: "border-orange-200/80 bg-[#FFF9F4] text-orange-700",
  },
};

export function ConnectorHeader({
  status,
  loading,
  onRefresh,
  refreshing,
  onBack,
}: ConnectorHeaderProps): React.ReactElement {
  const badge = STATUS_BADGE[status];

  return (
    <div className="space-y-4">
      <div className="py-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 87.3 78" aria-hidden="true">
                <path
                  d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
                  fill="#0066da"
                />
                <path
                  d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
                  fill="#00ac47"
                />
                <path
                  d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
                  fill="#ea4335"
                />
                <path
                  d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
                  fill="#00832d"
                />
                <path
                  d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
                  fill="#2684fc"
                />
                <path
                  d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
                  fill="#ffba00"
                />
              </svg>
              <h1 className="text-xl font-semibold tracking-tight text-[#141210]">
                Google Drive
              </h1>
            </div>
            <p className="text-sm text-neutral-500">
              Stream post drafts, sentiment scores, and campaign reports directly to your Google Drive.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 self-start sm:self-center">
            <div
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${badge.pill}`}
            >
              <span className={`h-2 w-2 rounded-full ${badge.dot}`} aria-hidden="true" />
              <span>{loading ? "Checking status..." : badge.label}</span>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing || loading}
              aria-label="Refresh connector status"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-orange-200/80 bg-[#FFF9F4] text-neutral-600 transition-colors hover:border-[#EA580C]/40 hover:text-[#EA580C] disabled:opacity-50"
            >
              <svg
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
