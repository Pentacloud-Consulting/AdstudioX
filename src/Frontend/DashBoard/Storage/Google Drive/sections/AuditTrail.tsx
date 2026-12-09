"use client";

import React from "react";
import type { DriveAuditLogEntry } from "../types/drive.types";

interface AuditTrailProps {
  logs: DriveAuditLogEntry[];
  page: number;
  totalPages: number;
  total: number;
  loading: boolean;
  error: string | null;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
}

const ACTION_LABELS: Record<DriveAuditLogEntry["action"], string> = {
  connect: "Connect",
  test: "Connection Check",
  disconnect: "Disconnect",
  write: "BYOS Write",
  folder_update: "Folder Update",
  paths_update: "Config Update",
  health_check: "Health Check",
  reauth_required: "Re-auth Required",
};

export function AuditTrail({
  logs,
  page,
  totalPages,
  total,
  loading,
  error,
  onPageChange,
  onRefresh,
}: AuditTrailProps): React.ReactElement {
  return (
    <section className="py-7">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#141210]">Connector Audit Trail</h2>
          <p className="text-xs text-neutral-600">
            Recent OAuth handshakes, folder updates, health probes, and Drive writes ({total} events).
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="self-start rounded-xl border border-orange-200/80 bg-[#FFF9F4] px-3 py-1.5 text-xs font-semibold text-[#141210] transition-colors hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Logs"}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-orange-200 bg-[#FFFBF7] p-6 text-center text-xs text-neutral-500">
          {loading ? "Loading audit events..." : "No Google Drive audit events recorded yet."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-orange-100 text-[11px] uppercase tracking-wider text-neutral-400">
                <th className="py-2.5 pr-4 font-semibold">Action</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 pr-4 font-semibold">Details</th>
                <th className="py-2.5 pr-4 font-semibold">Latency</th>
                <th className="py-2.5 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/70">
              {logs.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#FFFBF7]">
                  <td className="py-3 pr-4 text-[11px] font-semibold text-[#141210]">
                    {ACTION_LABELS[entry.action] ?? entry.action}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        entry.status === "success"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {entry.status}
                    </span>
                  </td>
                  <td className="max-w-md py-3 pr-4 text-neutral-700">{entry.message}</td>
                  <td className="py-3 pr-4 text-[11px] text-neutral-500">
                    {entry.latencyMs !== null ? `${entry.latencyMs} ms` : "—"}
                  </td>
                  <td className="whitespace-nowrap py-3 text-[11px] text-neutral-500">
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-orange-100 pt-4 text-xs">
          <span className="text-neutral-500">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1 || loading}
              className="rounded-lg border border-orange-200/80 px-3 py-1 font-semibold text-[#141210] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages || loading}
              className="rounded-lg border border-orange-200/80 px-3 py-1 font-semibold text-[#141210] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
