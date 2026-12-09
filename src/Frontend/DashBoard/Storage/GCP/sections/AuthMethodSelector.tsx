"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, ShieldCheck } from "lucide-react";
import type { GcpAuthMethod, GcpSetupContext } from "../types/gcp.types";

interface AuthMethodSelectorProps {
  authMethod: GcpAuthMethod;
  setupContext: GcpSetupContext;
  disabled: boolean;
  onChange: (next: GcpAuthMethod) => void;
}

export default function AuthMethodSelector({
  authMethod,
  setupContext,
  disabled,
  onChange,
}: AuthMethodSelectorProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = async () => {
    if (!setupContext.platformServiceAccountEmail) return;
    await navigator.clipboard
      .writeText(setupContext.platformServiceAccountEmail)
      .catch(() => {});
    setCopiedEmail(true);
    window.setTimeout(() => setCopiedEmail(false), 1800);
  };

  return (
    <div className="pt-6 space-y-4">
      <div>
        <span className="block text-xs font-semibold text-[#141210]">
          Authentication Method
        </span>
        <span className="block text-[11px] text-stone-500">
          Grant bucket IAM permissions to adstudioX&apos;s platform service account or supply a JSON key.
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label="GCP Authentication Method"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        <button
          type="button"
          role="radio"
          aria-checked={authMethod === "grant_access"}
          disabled={disabled}
          onClick={() => onChange("grant_access")}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer disabled:opacity-60 ${
            authMethod === "grant_access"
              ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_8px_22px_-10px_rgba(234,88,12,0.28)]"
              : "bg-[#FFFBF7] border-orange-200/75 hover:border-orange-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#141210]">
              <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
              <span>Grant Access to adstudioX</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-semibold">
              Recommended
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Grant IAM roles on your GCS bucket to our platform service account. No secret key is shared or stored.
          </p>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={authMethod === "service_account_key"}
          disabled={disabled}
          onClick={() => onChange("service_account_key")}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer disabled:opacity-60 ${
            authMethod === "service_account_key"
              ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_8px_22px_-10px_rgba(234,88,12,0.28)]"
              : "bg-[#FFFBF7] border-orange-200/75 hover:border-orange-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#141210]">
              <KeyRound className="w-4 h-4 text-stone-500" />
              <span>Service Account Key (JSON)</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-600 text-[10px] font-medium">
              Legacy
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Paste or upload a Google Cloud Service Account JSON key encrypted via AES-256-GCM.
          </p>
        </button>
      </div>

      {authMethod === "grant_access" ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-200/80 p-4">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
            adstudioX Platform Service Account Email (Principal to Grant on Your Bucket)
          </span>
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-orange-100 px-3 py-2">
            <code className="text-xs font-semibold text-[#141210] truncate">
              {setupContext.platformServiceAccountEmail}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyEmail()}
              aria-label="Copy platform service account email"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EA580C] hover:underline cursor-pointer shrink-0"
            >
              {copiedEmail ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div
          role="note"
          className="rounded-xl bg-amber-50/80 border border-amber-200 px-4 py-3 text-xs text-amber-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            <strong>Security Tip:</strong> Long-lived Service Account JSON keys carry higher rotation overhead.{" "}
            <strong>Grant Access to adstudioX</strong> is safer because no private key leaves your GCP project.
          </span>
        </div>
      )}
    </div>
  );
}
