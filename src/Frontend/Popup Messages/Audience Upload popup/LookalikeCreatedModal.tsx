"use client";

import React from "react";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  Sparkles,
  Users,
  X,
} from "lucide-react";

export interface LookalikeModalResult {
  id: string;
  name: string;
  country: string;
  ratioPercent: number;
  seedName?: string | null;
}

export interface LookalikeCreatedModalProps {
  open: boolean;
  loading: boolean;
  lookalike: LookalikeModalResult | null;
  ratioPercent: number;
  seedName?: string | null;
  adAccountId?: string;
  error: string | null;
  onClose: () => void;
}

export default function LookalikeCreatedModal({
  open,
  loading,
  lookalike,
  ratioPercent,
  seedName,
  adAccountId,
  error,
  onClose,
}: LookalikeCreatedModalProps): React.ReactElement | null {
  if (!open) return null;

  const activePct = Math.min(
    10,
    Math.max(1, lookalike?.ratioPercent ?? ratioPercent)
  );
  // Visual similarity score: 1% = highest similarity (96%), 10% = broadest reach (55%)
  const similarityBar = Math.round(100 - (activePct - 1) * 5);
  const reachBar = Math.min(100, activePct * 10);

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const ringPercent = loading ? 65 : similarityBar;
  const dashOffset = circumference - (ringPercent / 100) * circumference;

  const numericActId = adAccountId ? adAccountId.replace(/^act_/i, "") : "";
  const audiencesUrl = numericActId
    ? `https://adsmanager.facebook.com/adsmanager/audiences?act=${encodeURIComponent(numericActId)}`
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lookalike-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-[24px] bg-white border border-orange-200/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 bg-gradient-to-r from-[#FFF9F4] via-orange-50/70 to-white border-b border-orange-100">
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                loading
                  ? "bg-orange-50 border-orange-200 text-[#EA580C]"
                  : error
                  ? "bg-red-50 border-red-200 text-red-700"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              {loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : error ? (
                <X className="w-3 h-3" />
              ) : (
                <CheckCircle2 className="w-3 h-3" />
              )}
              {loading
                ? "Building Lookalike in Meta..."
                : error
                ? "Lookalike Creation Failed"
                : "Lookalike Audience Created"}
            </span>
            <h2
              id="lookalike-modal-title"
              className="text-lg font-bold text-[#141210]"
            >
              {loading
                ? "Expanding Your Seed Audience"
                : error
                ? "Could not create Lookalike"
                : lookalike?.name || "Lookalike Audience"}
            </h2>
            {!loading && lookalike && (
              <p className="text-[11px] font-mono text-stone-500">
                Lookalike ID: {lookalike.id}
              </p>
            )}
          </div>

          {!loading && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="rounded-xl p-1.5 text-stone-400 hover:bg-orange-50 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-xs">
          {/* Expansion Flow Animation */}
          <div className="flex items-center justify-center gap-3">
            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border-2 ${
                  loading
                    ? "border-orange-300 bg-[#FFF9F4] text-[#EA580C] animate-pulse"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700"
                }`}
              >
                <Users className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-semibold text-stone-500">
                Seed CRM
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-2 w-2 rounded-full ${
                    loading
                      ? "bg-[#EA580C] animate-bounce"
                      : error
                      ? "bg-red-300"
                      : "bg-emerald-500"
                  }`}
                  style={
                    loading ? { animationDelay: `${i * 140}ms` } : undefined
                  }
                />
              ))}
            </div>

            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border-2 ${
                  loading
                    ? "border-[#EA580C] bg-orange-50 text-[#EA580C] animate-pulse"
                    : error
                    ? "border-red-200 bg-red-50 text-red-500"
                    : "border-[#EA580C] bg-orange-50 text-[#EA580C]"
                }`}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-semibold text-stone-500">
                Lookalike ({activePct}%)
              </span>
            </div>
          </div>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700">
              {error}
            </div>
          ) : (
            <>
              {/* Animated Ring + Info */}
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-4 items-center rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4">
                <div className="relative flex items-center justify-center mx-auto w-[124px] h-[124px]">
                  <svg
                    className={`w-[124px] h-[124px] -rotate-90 ${
                      loading ? "animate-pulse" : ""
                    }`}
                    viewBox="0 0 124 124"
                  >
                    <circle
                      cx="62"
                      cy="62"
                      r={radius}
                      fill="none"
                      stroke="#FED7AA"
                      strokeWidth="11"
                      opacity="0.45"
                    />
                    <circle
                      cx="62"
                      cy="62"
                      r={radius}
                      fill="none"
                      stroke="#EA580C"
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-[#141210]">
                      {activePct}%
                    </span>
                    <span className="text-[10px] font-semibold text-stone-500">
                      Tier
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-[#141210]">
                    {loading
                      ? "Sending Lookalike spec to Meta..."
                      : "Ready to Populate in Meta Ads Manager"}
                  </p>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {loading
                      ? "Meta is creating a new Lookalike audience modeled on your seed CRM contacts."
                      : `Meta will continuously match people similar to "${lookalike?.seedName || seedName || "your seed audience"}". Location targeting is chosen when you build your Ad Set (Meta v27).`}
                  </p>
                </div>
              </div>

              {/* Animated Comparison Bars */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">
                  <BarChart3 className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Similarity vs. Reach Graph ({activePct}% Tier)</span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-stone-700">
                    <span>Similarity Match Precision</span>
                    <span className="font-bold text-[#EA580C]">
                      {activePct === 1 ? "Highest" : activePct <= 3 ? "High" : "Moderate"}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-orange-50 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#F97316] transition-all duration-700 ease-out ${
                        loading ? "animate-pulse" : ""
                      }`}
                      style={{ width: `${similarityBar}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-stone-700">
                    <span>Relative Audience Expansion Scale</span>
                    <span className="font-bold text-emerald-700">
                      {activePct}% / 10%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-emerald-50 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-emerald-500 transition-all duration-700 ease-out ${
                        loading ? "animate-pulse" : ""
                      }`}
                      style={{ width: `${reachBar}%` }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-orange-100 bg-[#FFFBF7]">
          {audiencesUrl && !loading ? (
            <a
              href={audiencesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-50"
            >
              <span>View in Meta Audiences</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span />
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-xl bg-[#141210] px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer disabled:opacity-50"
          >
            {loading ? "Creating..." : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
}

