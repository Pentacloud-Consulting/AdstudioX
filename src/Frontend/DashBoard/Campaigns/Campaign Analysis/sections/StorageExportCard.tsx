"use client";

import React, { useState } from "react";
import { CheckCircle2, Database, Loader2 } from "lucide-react";
import { exportCampaignAnalysisApi } from "../services/analysis.api";

interface StorageExportCardProps {
  campaignId: string;
  onOpenStorage?: () => void;
}

export default function StorageExportCard({
  campaignId,
  onOpenStorage,
}: StorageExportCardProps) {
  const [exporting, setExporting] = useState(false);
  const [noConnection, setNoConnection] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setResultMsg(null);
    setErrorMsg(null);

    const res = await exportCampaignAnalysisApi(campaignId, [
      "sentiment",
      "report",
    ]);

    if (res.ok) {
      setNoConnection(false);
      setResultMsg(
        `Delivered ${res.data.writtenCount} aggregated documents (sentiment & report) to ${res.data.provider}.`
      );
    } else if (res.error.code === "no_connection") {
      setNoConnection(true);
      setErrorMsg(res.error.message);
    } else {
      setErrorMsg(res.error.message);
    }
    setExporting(false);
  };

  return (
    <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#EA580C]" />
          <h3 className="text-sm font-semibold text-[#141210]">
            Zero-Retention BYOS Export
          </h3>
        </div>
        <p className="text-xs text-stone-500">
          Export aggregated sentiment counts and KPI report directly to your own storage (never exports raw comments or usernames).
        </p>
        {resultMsg && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {resultMsg}
          </p>
        )}
        {errorMsg && (
          <p className="text-xs font-medium text-amber-800 pt-1">
            {errorMsg}{" "}
            {noConnection && onOpenStorage && (
              <button
                type="button"
                onClick={onOpenStorage}
                className="underline font-semibold text-[#EA580C] cursor-pointer ml-1"
              >
                Open Storage Settings →
              </button>
            )}
          </p>
        )}
      </div>

      <button
        type="button"
        disabled={exporting || noConnection}
        onClick={() => void handleExport()}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
      >
        {exporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        <span>
          {noConnection
            ? "No Storage Connected"
            : exporting
            ? "Sending..."
            : "Send to my storage"}
        </span>
      </button>
    </div>
  );
}

