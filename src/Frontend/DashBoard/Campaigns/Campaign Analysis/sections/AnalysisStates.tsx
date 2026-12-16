"use client";

import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { EmptyState } from "../../shared";
import type { ApiErrorShape } from "../types/analysis.types";

export function AnalysisLoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-20 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse"
          />
        ))}
      </div>
      <div className="h-52 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse" />
    </div>
  );
}

interface AnalysisErrorStateProps {
  error: ApiErrorShape;
  channel?: "facebook" | "instagram" | "linkedin";
  onRetry: () => void;
  onOpenIntegration?: (ch: "fb" | "instagram" | "linkedin") => void;
}

export function AnalysisErrorState({
  error,
  channel = "instagram",
  onRetry,
  onOpenIntegration,
}: AnalysisErrorStateProps) {
  let friendlyTitle = "Could not analyze campaign";
  const friendlyMessage = error.message;
  let showConnectBtn = false;

  if (error.code === "no_account") {
    friendlyTitle = "Connect this account in Social Integrations";
    showConnectBtn = true;
  } else if (error.code === "token_expired") {
    friendlyTitle = "Reconnect your account";
    showConnectBtn = true;
  } else if (error.code === "missing_permission") {
    friendlyTitle = "Missing Platform Permissions";
    showConnectBtn = true;
  } else if (error.code === "rate_limited") {
    friendlyTitle = "API Rate Limit Reached";
  } else if (error.code === "timeout") {
    friendlyTitle = "Request Timed Out";
  }

  return (
    <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-6 space-y-3">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#141210]">
            {friendlyTitle}
          </h3>
          <p className="text-xs text-stone-600">{friendlyMessage}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pl-7">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#EA580C]" />
          Retry
        </button>

        {showConnectBtn && onOpenIntegration && (
          <button
            type="button"
            onClick={() =>
              onOpenIntegration(channel === "facebook" ? "fb" : channel)
            }
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
          >
            Open Social Integrations →
          </button>
        )}
      </div>
    </div>
  );
}

export function AnalysisUnsupportedOrEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return <EmptyState title={title} description={description} />;
}

