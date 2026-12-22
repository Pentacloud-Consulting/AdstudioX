"use client";

import React from "react";
import type {
  DriveConnectorPublicMetadata,
  DriveConnectorStatus,
} from "../types/drive.types";

interface AccountConnectCardProps {
  connector: DriveConnectorPublicMetadata | null;
  status: DriveConnectorStatus;
  connectingOAuth: boolean;
  onConnectGoogle: () => void;
}

export function AccountConnectCard({
  connector,
  status,
  connectingOAuth,
  onConnectGoogle,
}: AccountConnectCardProps): React.ReactElement {
  const isConnected = status === "connected" && connector !== null;
  const needsReauth = status === "reauth_required";

  return (
    <section className="py-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#EA580C]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#141210]">
              Google Account Authorization
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-neutral-600">
            Authorize with OAuth 2.0 + PKCE (<code className="font-semibold text-[#EA580C]">S256</code>).
            adstudioX only requests <code className="font-semibold text-[#EA580C]">drive.file</code> access
            — we can only access folders and files created by or explicitly opened with this app.
          </p>
        </div>

        {isConnected ? (
          <div className="flex items-center gap-3.5 rounded-2xl border border-orange-200/80 bg-[#FFF9F4] px-4 py-3">
            {connector.avatarUrl ? (
              <img
                src={connector.avatarUrl}
                alt={connector.displayName || "Google account avatar"}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full border border-orange-200 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EA580C] text-sm font-bold text-white">
                {(connector.displayName || connector.maskedEmail || "G").charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-bold text-[#141210]">
                  {connector.displayName || "Google Workspace User"}
                </p>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                  Verified
                </span>
              </div>
              <p className="truncate text-xs text-neutral-600">
                {connector.maskedEmail}
              </p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onConnectGoogle}
            disabled={connectingOAuth}
            className="inline-flex shrink-0 items-center justify-center gap-3 rounded-2xl border border-orange-200/90 bg-[#FFF9F4] px-5 py-3 text-sm font-semibold text-[#141210] shadow-sm transition-all hover:border-[#EA580C] hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            <span>
              {connectingOAuth
                ? "Redirecting to Google..."
                : needsReauth
                  ? "Reconnect Google Drive"
                  : "Connect with Google"}
            </span>
          </button>
        )}
      </div>

      {needsReauth && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
          Your Google refresh token was revoked or expired (<code className="font-semibold">invalid_grant</code>).
          Click <strong>Reconnect Google Drive</strong> above to re-authorize without losing your folder and pipeline settings.
        </div>
      )}

      {status === "error" && connector?.lastError && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/80 px-4 py-3 text-xs text-red-800">
          <strong>Last error:</strong> {connector.lastError}
        </div>
      )}
    </section>
  );
}
