"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, ShieldCheck } from "lucide-react";
import type { AwsAuthMethod, AwsSetupContext } from "../types/aws.types";

interface AuthMethodSelectorProps {
  authMethod: AwsAuthMethod;
  setupContext: AwsSetupContext;
  disabled: boolean;
  onChange: (next: AwsAuthMethod) => void;
}

export default function AuthMethodSelector({
  authMethod,
  setupContext,
  disabled,
  onChange,
}: AuthMethodSelectorProps) {
  const [copiedField, setCopiedField] = useState<"account" | "external" | null>(
    null
  );

  const handleCopy = async (field: "account" | "external", value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  return (
    <div className="pt-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="block text-xs font-semibold text-[#141210]">
            Authentication Method
          </span>
          <span className="block text-[11px] text-stone-500">
            Choose cross-account IAM Role delegation or dedicated IAM user keys.
          </span>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="AWS Authentication Method"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        <button
          type="button"
          role="radio"
          aria-checked={authMethod === "iam_role"}
          disabled={disabled}
          onClick={() => onChange("iam_role")}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer disabled:opacity-60 ${
            authMethod === "iam_role"
              ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_8px_22px_-10px_rgba(234,88,12,0.28)]"
              : "bg-[#FFFBF7] border-orange-200/75 hover:border-orange-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#141210]">
              <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
              <span>IAM Role (STS AssumeRole)</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-semibold">
              Recommended
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Short-lived temporary STS tokens scoped with your unique External ID. No static secret keys stored.
          </p>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={authMethod === "access_keys"}
          disabled={disabled}
          onClick={() => onChange("access_keys")}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer disabled:opacity-60 ${
            authMethod === "access_keys"
              ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_8px_22px_-10px_rgba(234,88,12,0.28)]"
              : "bg-[#FFFBF7] border-orange-200/75 hover:border-orange-300"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#141210]">
              <KeyRound className="w-4 h-4 text-stone-500" />
              <span>IAM Access Keys</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-600 text-[10px] font-medium">
              Legacy
            </span>
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Connect with an IAM User Access Key ID &amp; Secret Key encrypted via AES-256-GCM.
          </p>
        </button>
      </div>

      {authMethod === "iam_role" ? (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1">
              adstudioX AWS Account ID
            </span>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-orange-100 px-3 py-1.5">
              <code className="text-xs font-semibold text-[#141210] truncate">
                {setupContext.platformAccountId}
              </code>
              <button
                type="button"
                onClick={() =>
                  void handleCopy("account", setupContext.platformAccountId)
                }
                aria-label="Copy AWS Account ID"
                className="text-stone-400 hover:text-[#EA580C] cursor-pointer shrink-0"
              >
                {copiedField === "account" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1">
              Generated External ID (Server-Pinned)
            </span>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-orange-100 px-3 py-1.5">
              <code className="text-xs font-semibold text-[#EA580C] truncate">
                {setupContext.externalId || "Generating..."}
              </code>
              <button
                type="button"
                disabled={!setupContext.externalId}
                onClick={() =>
                  void handleCopy("external", setupContext.externalId)
                }
                aria-label="Copy External ID"
                className="text-stone-400 hover:text-[#EA580C] cursor-pointer shrink-0 disabled:opacity-40"
              >
                {copiedField === "external" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="note"
          className="rounded-xl bg-amber-50/80 border border-amber-200 px-4 py-3 text-xs text-amber-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            <strong>Security Tip:</strong> IAM Role delegation with External ID is strongly recommended over long-lived Access Keys so credentials auto-rotate hourly.
          </span>
        </div>
      )}
    </div>
  );
}
