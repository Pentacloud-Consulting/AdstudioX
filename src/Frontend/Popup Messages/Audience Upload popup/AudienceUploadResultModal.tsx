"use client";

import React from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type { AudienceUploadOutcome } from "@/Backend/CRM/audienceUpload.service";

export interface AudienceUploadResultModalProps {
  open: boolean;
  outcome: AudienceUploadOutcome | null;
  refreshing?: boolean;
  onRefreshVerification?: () => void;
  onClose: () => void;
  onGoToLookalike?: () => void;
}

function formatNum(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return val.toLocaleString();
}

export default function AudienceUploadResultModal({
  open,
  outcome,
  refreshing = false,
  onRefreshVerification,
  onClose,
  onGoToLookalike,
}: AudienceUploadResultModalProps): React.ReactElement | null {
  if (!open || !outcome) return null;

  const total = Math.max(1, outcome.totalLeads);
  const uploaded = outcome.uploadedCount;
  const unqualified = outcome.skippedCount + outcome.failedCount;
  const acceptedPercent = Math.min(100, Math.round((uploaded / total) * 100));
  const unqualifiedPercent = Math.min(
    100,
    Math.round((unqualified / total) * 100)
  );
  const isVerifiedByPlatform = outcome.matchRatePercent !== null;
  const ringPercent = isVerifiedByPlatform
    ? (outcome.matchRatePercent ?? 0)
    : acceptedPercent;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (ringPercent / 100) * circumference;

  const platformLabel =
    outcome.channel === "instagram"
      ? "Instagram (Meta Ads Manager)"
      : outcome.channel === "facebook"
      ? "Facebook (Meta Ads Manager)"
      : "LinkedIn Campaign Manager";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audience-upload-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-[24px] bg-white border border-orange-200/90 shadow-2xl overflow-hidden transition-all duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 bg-gradient-to-r from-[#FFF9F4] to-white border-b border-orange-100">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3 h-3" />
              Sent to {platformLabel}
            </span>
            <h2
              id="audience-upload-modal-title"
              className="text-lg font-bold text-[#141210]"
            >
              {outcome.audienceName}
            </h2>
            <p className="text-[11px] font-mono text-stone-500">
              Audience ID: {outcome.audienceId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="rounded-xl p-1.5 text-stone-400 hover:bg-orange-50 hover:text-stone-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-xs">
          {/* Animated Ring Chart + Status */}
          <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-5 items-center rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4">
            <div className="relative flex items-center justify-center mx-auto w-[132px] h-[132px]">
              <svg
                className="w-[132px] h-[132px] -rotate-90"
                viewBox="0 0 132 132"
              >
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="#FED7AA"
                  strokeWidth="12"
                  opacity="0.45"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke={isVerifiedByPlatform ? "#EA580C" : "#10B981"}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold text-[#141210]">
                  {ringPercent}%
                </span>
                <span className="text-[10px] font-semibold text-stone-500">
                  {isVerifiedByPlatform ? "Matched" : "Accepted"}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                {isVerifiedByPlatform ? (
                  <ShieldCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
                )}
                <p className="text-sm font-bold text-[#141210]">
                  {isVerifiedByPlatform
                    ? `${outcome.matchRatePercent}% Verified by Platform`
                    : "Verification in Progress"}
                </p>
              </div>
              <p className="text-[11px] text-stone-600 leading-relaxed">
                {isVerifiedByPlatform
                  ? `Platform matched approximately ${formatNum(outcome.matchLowerBound)}–${formatNum(outcome.matchUpperBound)} of your ${uploaded} uploaded leads.`
                  : `${uploaded} of ${outcome.totalLeads} leads passed validation and were hashed (SHA-256) & sent. ${platformLabel} typically finishes matching within 24–48 hours.`}
              </p>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-orange-200/80 px-2.5 py-1 text-[10px] font-semibold text-stone-600">
                Status:{" "}
                <span className="text-[#EA580C]">
                  {outcome.deliveryStatus ||
                    outcome.operationStatus ||
                    "Submitted · Populating"}
                </span>
              </div>
            </div>
          </div>

          {/* Animated Bar Graph Breakdown */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
              Record Matching Breakdown (Out of {outcome.totalLeads} leads)
            </p>

            {/* Total */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-stone-700">
                <span>Total Report Leads</span>
                <span className="font-bold">{outcome.totalLeads} (100%)</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#141210] transition-all duration-700 ease-out"
                  style={{ width: "100%" }}
                />
              </div>
            </div>

            {/* Qualified / Uploaded */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-stone-700">
                <span>Qualified &amp; Uploaded (Valid Email · SHA-256)</span>
                <span className="font-bold text-emerald-700">
                  {uploaded} ({acceptedPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-emerald-50 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-700 ease-out"
                  style={{ width: `${acceptedPercent}%` }}
                />
              </div>
            </div>

            {/* Unqualified / Rejected / Skipped */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-stone-700">
                <span>Unqualified / Skipped / Invalid</span>
                <span className="font-bold text-amber-700">
                  {unqualified} ({unqualifiedPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-amber-50 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-700 ease-out"
                  style={{ width: `${unqualifiedPercent}%` }}
                />
              </div>
            </div>

            {/* Platform Verified Match */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-stone-700">
                <span>Platform Matched (Live Verification)</span>
                <span className="font-bold text-[#EA580C]">
                  {isVerifiedByPlatform
                    ? `~${formatNum(outcome.matchLowerBound)}–${formatNum(outcome.matchUpperBound)} (${outcome.matchRatePercent}%)`
                    : "Pending (24–48 hrs)"}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-orange-50 overflow-hidden">
                {isVerifiedByPlatform ? (
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#F97316] transition-all duration-700 ease-out"
                    style={{ width: `${outcome.matchRatePercent ?? 0}%` }}
                  />
                ) : (
                  <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-orange-200 via-orange-400 to-orange-200 animate-pulse" />
                )}
              </div>
            </div>
          </div>

          <p className="text-[10px] text-stone-400 text-center">
            Zero retention: only aggregate counts &amp; Audience IDs are shown — no raw emails are stored on AdStudioX.
          </p>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-orange-100 bg-[#FFFBF7]">
          {onRefreshVerification ? (
            <button
              type="button"
              disabled={refreshing}
              onClick={onRefreshVerification}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-50"
            >
              {refreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Re-check Verification</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {outcome.channel !== "linkedin" && onGoToLookalike && (
              <button
                type="button"
                onClick={onGoToLookalike}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Create Lookalike</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#141210] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

