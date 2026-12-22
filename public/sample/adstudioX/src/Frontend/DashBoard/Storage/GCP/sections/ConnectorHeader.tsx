"use client";

import React from "react";
import { FolderKanban, ShieldCheck } from "lucide-react";
import type { ConnectorStatus } from "../types/gcp.types";

interface ConnectorHeaderProps {
  status: ConnectorStatus;
  loading: boolean;
}

export default function ConnectorHeader({
  status,
  loading,
}: ConnectorHeaderProps) {
  const badgeConfig =
    status === "connected"
      ? {
          label: "Active Vault Link",
          dotClass: "bg-emerald-500",
          pillClass: "bg-[#FFF9F4] border-orange-200 text-[#EA580C]",
        }
      : status === "error"
      ? {
          label: "Vault Link Error",
          dotClass: "bg-red-500",
          pillClass: "bg-red-50 border-red-200 text-red-700",
        }
      : {
          label: "Ready to Configure",
          dotClass: "bg-stone-400",
          pillClass: "bg-[#FFFBF7] border-orange-200/80 text-stone-600",
        };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-200">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-stone-900">
          Google Cloud Storage
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Stream post drafts, sentiment scores, and campaign reports directly to your GCS bucket.
        </p>
      </div>

      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-semibold shrink-0 self-start sm:self-auto ${badgeConfig.pillClass}`}
      >
        <FolderKanban className="w-3.5 h-3.5" />
        <span
          className={`w-2 h-2 rounded-full ${
            loading ? "bg-amber-400 animate-pulse" : badgeConfig.dotClass
          }`}
        />
        <span>{loading ? "Checking Vault..." : badgeConfig.label}</span>
      </span>
    </div>
  );
}
