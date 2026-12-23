"use client";

import React from "react";
import {
  CheckCircle2,
  Database,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import type { CrmReportImportRecord } from "@/Backend/CRM/crm.types";

export interface AudienceBuilderFetchModalProps {
  open: boolean;
  loading: boolean;
  reports: CrmReportImportRecord[];
  error: string | null;
  onSelectReport?: (reportKey: string) => void;
  onClose: () => void;
}

export default function AudienceBuilderFetchModal({
  open,
  loading,
  reports,
  error,
  onSelectReport,
  onClose,
}: AudienceBuilderFetchModalProps): React.ReactElement | null {
  if (!open) return null;

  const totalLeads = reports.reduce(
    (sum, r) => sum + (r.importedCount || 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fetch-audience-modal-title"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-[24px] bg-white border border-orange-200/90 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gradient Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 bg-gradient-to-r from-[#FFF9F4] via-orange-50/70 to-white border-b border-orange-100">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-[#EA580C]">
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : error ? (
                <X className="w-4 h-4 text-red-600" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </span>
            <div>
              <h2
                id="fetch-audience-modal-title"
                className="text-sm font-bold text-[#141210]"
              >
                {loading
                  ? "Fetching from Audience Builder..."
                  : error
                  ? "Could not fetch reports"
                  : "Data Ready for Ad Manager!"}
              </h2>
              <p className="text-[11px] text-stone-500">
                {loading
                  ? "Syncing your imported CRM reports & lead counts"
                  : error
                  ? "Please check your connection and try again"
                  : `${reports.length} report${reports.length === 1 ? "" : "s"} · ${totalLeads} total leads loaded`}
              </p>
            </div>
          </div>

          {!loading && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="rounded-lg p-1 text-stone-400 hover:bg-orange-50 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Cute Transfer Animation Stage */}
        <div className="px-6 py-6 space-y-5 text-xs">
          <div className="flex items-center justify-center gap-4 py-2">
            {/* Source Node */}
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-all ${
                  loading
                    ? "border-orange-300 bg-[#FFF9F4] text-[#EA580C] animate-pulse"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700"
                }`}
              >
                <Database className="w-5 h-5" />
              </div>
              <span className="text-[10px] font-semibold text-stone-500">
                Audience Builder
              </span>
            </div>

            {/* Animated Connector Dots */}
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className={`h-2 w-2 rounded-full ${
                    loading
                      ? "bg-[#EA580C] animate-bounce"
                      : error
                      ? "bg-red-300"
                      : "bg-emerald-500"
                  }`}
                  style={
                    loading ? { animationDelay: `${idx * 150}ms` } : undefined
                  }
                />
              ))}
            </div>

            {/* Destination Node */}
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border-2 transition-all ${
                  loading
                    ? "border-orange-200 bg-white text-stone-400"
                    : error
                    ? "border-red-200 bg-red-50 text-red-500"
                    : "border-[#EA580C] bg-orange-50 text-[#EA580C]"
                }`}
              >
                {loading ? (
                  <UploadCloud className="w-5 h-5 animate-pulse" />
                ) : error ? (
                  <X className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </div>
              <span className="text-[10px] font-semibold text-stone-500">
                Campaign Add Data
              </span>
            </div>
          </div>

          {/* Progress Bar while loading */}
          {loading && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-orange-100 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#EA580C] via-[#F97316] to-amber-400 animate-pulse" />
              </div>
              <p className="text-center text-[11px] text-stone-500">
                Reading imported HubSpot / Zoho / CSV reports from your workspace...
              </p>
            </div>
          )}

          {/* Error State */}
          {!loading && error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700">
              {error}
            </div>
          )}

          {/* Fetched Reports List */}
          {!loading && !error && (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {reports.length === 0 ? (
                <div className="rounded-xl border border-dashed border-orange-200 bg-[#FFFBF7] p-4 text-center text-stone-500">
                  No imported reports found in Audience Builder yet. Import a
                  HubSpot, Zoho, or CSV list first!
                </div>
              ) : (
                reports.map((r) => {
                  const key = `${r.provider}::${r.reportId}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onSelectReport?.(key);
                        onClose();
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-xl border border-orange-200/70 bg-[#FFFBF7] hover:bg-orange-50 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#141210] truncate">
                          {r.reportName}
                        </p>
                        <p className="text-[10px] capitalize text-stone-500">
                          Source: {r.provider}
                        </p>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                        {r.importedCount} leads
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-orange-100 bg-[#FFFBF7]">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-xl bg-[#141210] px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer disabled:opacity-50"
          >
            {loading ? "Syncing..." : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
}

