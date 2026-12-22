"use client";

import React from "react";
import type {
  DriveCheckItem,
  DriveConnectorStatus,
} from "../types/drive.types";

interface ConnectionActionsProps {
  status: DriveConnectorStatus;
  hasConnector: boolean;
  testing: boolean;
  disconnecting: boolean;
  connectingOAuth: boolean;
  lastTestLatency: number | null;
  lastTestChecks: DriveCheckItem[] | null;
  onTestConnection: () => void;
  onReconnect: () => void;
  onOpenDisconnectModal: () => void;
}

export function ConnectionActions({
  status,
  hasConnector,
  testing,
  disconnecting,
  connectingOAuth,
  lastTestLatency,
  lastTestChecks,
  onTestConnection,
  onReconnect,
  onOpenDisconnectModal,
}: ConnectionActionsProps): React.ReactElement {
  const canTest = status === "connected";

  return (
    <section className="py-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#141210]">Connection Controls</h2>
          <p className="text-xs text-neutral-600">
            Verify live Drive write/delete access, rotate OAuth consent, or revoke tokens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onTestConnection}
            disabled={!canTest || testing || disconnecting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DC4C04] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {testing ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Verifying...</span>
              </>
            ) : (
              <span>Verify Connection</span>
            )}
          </button>

          <button
            type="button"
            onClick={onReconnect}
            disabled={connectingOAuth || disconnecting}
            className="inline-flex items-center gap-2 rounded-xl border border-orange-200/90 bg-[#FFF9F4] px-4 py-2.5 text-xs font-semibold text-[#141210] transition-colors hover:border-[#EA580C] hover:text-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {connectingOAuth ? "Redirecting..." : "Reconnect"}
          </button>

          {hasConnector && (
            <button
              type="button"
              onClick={onOpenDisconnectModal}
              disabled={disconnecting || testing}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {disconnecting ? "Disconnecting..." : "Disconnect & Revoke"}
            </button>
          )}
        </div>
      </div>

      {lastTestChecks && lastTestChecks.length > 0 && (
        <div className="mt-5 rounded-2xl border border-orange-200/70 bg-[#FFFBF7] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[#141210]">
              Live Drive Verification Checks
            </span>
            {lastTestLatency !== null && (
              <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#EA580C]">
                {lastTestLatency} ms
              </span>
            )}
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {lastTestChecks.map((check) => (
              <li
                key={check.name}
                className="flex items-start gap-2 rounded-xl border border-orange-100 bg-white px-3 py-2 text-xs"
              >
                <span
                  className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    check.passed
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                  }`}
                  aria-hidden="true"
                >
                  {check.passed ? "✓" : "✕"}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-[#141210]">{check.name}</p>
                  <p className="truncate text-[11px] text-neutral-600">{check.message}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
