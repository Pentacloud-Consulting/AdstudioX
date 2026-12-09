"use client";

import React from "react";
import type {
  DriveConnectorPublicMetadata,
  DriveConnectorStatus,
} from "../types/drive.types";

interface VaultTelemetryProps {
  connector: DriveConnectorPublicMetadata | null;
  status: DriveConnectorStatus;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString();
}

export function VaultTelemetry({
  connector,
  status,
}: VaultTelemetryProps): React.ReactElement {
  const latencyDisplay =
    connector?.lastLatencyMs !== null && connector?.lastLatencyMs !== undefined
      ? `${connector.lastLatencyMs} ms`
      : "—";

  const scopeLabel =
    connector?.grantedScopes && connector.grantedScopes.length > 0
      ? connector.grantedScopes
          .map((s) => s.replace("https://www.googleapis.com/auth/", ""))
          .join(", ")
      : "drive.file";

  const cards = [
    {
      label: "Vault Status",
      value:
        status === "connected"
          ? "Connected"
          : status === "reauth_required"
            ? "Re-auth Needed"
            : status === "error"
              ? "Error"
              : "Disconnected",
      sub: connector ? "AES-256-GCM encrypted token" : "No active grant",
    },
    {
      label: "Masked Account",
      value: connector?.maskedEmail || "Not linked",
      sub: connector?.displayName || "OAuth 2.0 + PKCE",
    },
    {
      label: "Root Folder",
      value: connector?.rootFolderName || "adstudioX",
      sub: connector?.rootFolderId
        ? `ID: ${connector.rootFolderId.slice(0, 12)}...`
        : "Auto-created on connect",
    },
    {
      label: "OAuth Scope & Latency",
      value: latencyDisplay,
      sub: `Scope: ${scopeLabel} • Verified: ${formatTimestamp(connector?.lastTestedAt ?? null)}`,
    },
  ];

  return (
    <section className="py-7">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold text-[#141210]">Vault Telemetry</h2>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
          Zero-Secret Readout
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-orange-200/60 bg-[#FFF9F4] p-4"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              {item.label}
            </p>
            <p className="mt-1.5 truncate text-sm font-bold text-[#141210]">
              {item.value}
            </p>
            <p className="mt-1 truncate text-[11px] text-neutral-600">{item.sub}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
