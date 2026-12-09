"use client";

import React from "react";
import {
  AlertCircle,
  Clock,
  FolderKanban,
  Globe,
  HardDrive,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import type {
  ConnectorStatus,
  GcpConnectorPublicMetadata,
} from "../types/gcp.types";

interface VaultTelemetryProps {
  connector: GcpConnectorPublicMetadata | null;
  status: ConnectorStatus;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Not checked yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function VaultTelemetry({
  connector,
  status,
  loading,
  refreshing,
  error,
  onRefresh,
}: VaultTelemetryProps) {
  const statusLabel =
    status === "connected"
      ? "Connected"
      : status === "error"
      ? "Error"
      : "Disconnected";

  const statusTone =
    status === "connected"
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : status === "error"
      ? "text-red-700 bg-red-50 border-red-200"
      : "text-stone-600 bg-stone-100 border-stone-200";

  return (
    <section
      aria-label="GCP storage vault telemetry"
      className="py-7"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-[#141210]">
            Vault Link Telemetry
          </h2>
          <p className="text-xs text-stone-500">
            Live bucket metadata health and masked GCP details (secrets never leave the vault).
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || refreshing || !connector}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#EA580C]" : ""}`}
          />
          <span>{refreshing ? "Checking..." : "Refresh Health"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {connector?.lastError && status === "error" && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Last health check error: {connector.lastError}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-20 rounded-xl bg-[#FFFBF7] border border-orange-100 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 block mb-1.5">
              Status
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold ${statusTone}`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mb-1">
              <HardDrive className="w-3 h-3 text-[#EA580C]" />
              <span>Bucket (Masked)</span>
            </span>
            <strong className="text-sm font-semibold text-[#141210] truncate block">
              {connector?.maskedBucket ?? "Not configured"}
            </strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mb-1">
              <FolderKanban className="w-3 h-3 text-[#EA580C]" />
              <span>Project (Masked)</span>
            </span>
            <strong className="text-sm font-semibold text-[#141210] truncate block">
              {connector?.maskedProject ?? "—"}
            </strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mb-1">
              <Globe className="w-3 h-3 text-[#EA580C]" />
              <span>Location</span>
            </span>
            <strong className="text-sm font-semibold text-[#141210] truncate block">
              {connector?.location ?? "—"}
            </strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mb-1">
              <KeyRound className="w-3 h-3 text-[#EA580C]" />
              <span>Auth Mode</span>
            </span>
            <strong className="text-sm font-semibold text-[#141210] truncate block">
              {connector
                ? connector.authMethod === "grant_access"
                  ? "Grant Access"
                  : "JSON Key"
                : "—"}
            </strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-[11px] font-medium text-stone-500 flex items-center gap-1 mb-1">
              <Clock className="w-3 h-3 text-[#EA580C]" />
              <span>Last Verified · Latency</span>
            </span>
            <strong className="text-sm font-semibold text-[#141210] block truncate">
              {connector
                ? `${formatTimestamp(connector.lastTestedAt)}${
                    connector.lastLatencyMs !== null
                      ? ` · ${connector.lastLatencyMs} ms`
                      : ""
                  }`
                : "No checks recorded"}
            </strong>
          </div>
        </div>
      )}
    </section>
  );
}
