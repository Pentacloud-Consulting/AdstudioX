"use client";

import React from "react";

interface DisconnectModalProps {
  open: boolean;
  disconnecting: boolean;
  maskedEmail: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DisconnectModal({
  open,
  disconnecting,
  maskedEmail,
  onCancel,
  onConfirm,
}: DisconnectModalProps): React.ReactElement | null {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-disconnect-title"
    >
      <div className="w-full max-w-md rounded-[24px] border border-orange-200/80 bg-white p-6 shadow-xl">
        <div className="flex items-center gap-2.5 text-red-600">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-red-100 text-sm font-bold">
            !
          </span>
          <h3 id="drive-disconnect-title" className="text-base font-bold text-[#141210]">
            Disconnect & Revoke Google Drive?
          </h3>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-neutral-600">
          This will permanently delete the encrypted OAuth refresh token for{" "}
          <strong className="text-[#141210]">{maskedEmail || "your Google account"}</strong>{" "}
          from our vault and revoke access at Google. Existing files already exported to your
          Google Drive will not be deleted.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={disconnecting}
            className="rounded-xl border border-orange-200/80 bg-[#FFF9F4] px-4 py-2 text-xs font-semibold text-[#141210] hover:border-orange-300 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={disconnecting}
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {disconnecting ? "Revoking..." : "Disconnect & Revoke"}
          </button>
        </div>
      </div>
    </div>
  );
}
