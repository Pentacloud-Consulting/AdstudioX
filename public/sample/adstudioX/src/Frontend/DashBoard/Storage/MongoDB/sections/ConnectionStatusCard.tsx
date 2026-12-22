"use client";

import React from "react";
import type {
  ConnectorPublicMetadata,
  ConnectorStatus,
} from "../types/mongodb.types";

interface ConnectionStatusCardProps {
  connector: ConnectorPublicMetadata | null;
  status: ConnectorStatus;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
}

function formatLastTested(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleString();
}

export default function ConnectionStatusCard({
  connector,
  status,
  loading,
  refreshing,
  error,
  onRefresh,
}: ConnectionStatusCardProps): React.ReactElement {
  const latencyText =
    connector?.lastLatencyMs !== null && connector?.lastLatencyMs !== undefined
      ? `${connector.lastLatencyMs} ms`
      : "—";

  return (
    <section
      aria-label="Connection telemetry"
      className="py-7"
    >
      <div className="flex items-center justify-between pb-4">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">Connection Telemetry</h2>
          <p className="text-xs text-stone-500">
            Live cluster status and masked connection metadata.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing || loading}
          className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-50"
        >
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="border-b border-red-200 bg-red-50 px-6 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 divide-y divide-stone-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="px-6 py-4">
          <p className="text-xs text-stone-500">Status</p>
          <p className="mt-1 text-sm font-medium capitalize text-stone-900">
            {loading ? "Checking..." : status}
          </p>
        </div>

        <div className="px-6 py-4">
          <p className="text-xs text-stone-500">Cluster Host</p>
          <p className="mt-1 truncate text-xs font-medium text-stone-900">
            {connector?.maskedHost || "Not configured"}
          </p>
        </div>

        <div className="px-6 py-4">
          <p className="text-xs text-stone-500">Database</p>
          <p className="mt-1 truncate text-xs font-medium text-stone-900">
            {connector?.dbName || "—"}
          </p>
        </div>

        <div className="px-6 py-4">
          <p className="text-xs text-stone-500">Last Verified</p>
          <p className="mt-1 truncate text-xs font-medium text-stone-900">
            {formatLastTested(connector?.lastTestedAt ?? null)} ({latencyText})
          </p>
        </div>
      </div>
    </section>
  );
}
