"use client";

import React from "react";
import { Activity, CheckCircle2, Loader2, Shield, Unplug } from "lucide-react";
import type { PermissionCheckResult } from "../types/aws.types";

interface ConnectionActionsProps {
  testing: boolean;
  saving: boolean;
  disconnecting: boolean;
  canSave: boolean;
  isConfigured: boolean;
  latencyMs: number | null;
  permissions: PermissionCheckResult | null;
  onTest: () => void;
  onSave: () => void;
  onOpenDisconnect: () => void;
}

export default function ConnectionActions({
  testing,
  saving,
  disconnecting,
  canSave,
  isConfigured,
  latencyMs,
  permissions,
  onTest,
  onSave,
  onOpenDisconnect,
}: ConnectionActionsProps) {
  const busy = testing || saving || disconnecting;

  const permChips = permissions
    ? [
        ...(permissions.assumeRole !== undefined
          ? [{ label: "STS AssumeRole", ok: permissions.assumeRole }]
          : []),
        { label: "HeadBucket", ok: permissions.headBucket },
        { label: "Region Match", ok: permissions.regionMatch },
        { label: "PutObject", ok: permissions.putObject },
        { label: "DeleteObject", ok: permissions.deleteObject },
      ]
    : [];

  return (
    <div className="pt-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onTest}
            disabled={busy}
            aria-busy={testing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {testing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <Activity className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Verify Connection</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={busy || !canSave}
            aria-busy={saving}
            title={
              !canSave
                ? "Run Verify Connection on your bucket credentials first"
                : "Encrypt with AES-256-GCM and save connector"
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Encrypting &amp; Saving...</span>
              </>
            ) : (
              <>
                <Shield className="w-3.5 h-3.5" />
                <span>Save Encrypted Connector</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenDisconnect}
            disabled={busy || !isConfigured}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-xs font-medium text-stone-600 hover:text-red-600 hover:border-red-300 hover:bg-red-50/40 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Unplug className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        </div>

        {latencyMs !== null && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Verified · {latencyMs} ms</span>
          </span>
        )}
      </div>

      {permChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {permChips.map((chip) => (
            <span
              key={chip.label}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                chip.ok
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-700"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              <span>{chip.ok ? "✓" : "✕"}</span>
              <span>{chip.label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
