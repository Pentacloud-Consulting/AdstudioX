"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";

interface DisconnectModalProps {
  open: boolean;
  maskedHost: string | null;
  dbName: string | null;
  disconnecting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DisconnectModal({
  open,
  maskedHost,
  dbName,
  disconnecting,
  onCancel,
  onConfirm,
}: DisconnectModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disconnecting) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, disconnecting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="disconnect-modal-title"
    >
      <div
        onClick={() => !disconnecting && onCancel()}
        className="fixed inset-0 bg-[#141210]/45 backdrop-blur-xs"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-[24px] bg-white border border-orange-200 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onCancel}
          disabled={disconnecting}
          aria-label="Close disconnect dialog"
          className="absolute right-4 top-4 p-1.5 rounded-lg text-stone-400 hover:text-[#141210] hover:bg-stone-100 cursor-pointer disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mb-4">
          <AlertTriangle className="w-5 h-5" />
        </div>

        <h2
          id="disconnect-modal-title"
          className="text-lg font-semibold text-[#141210]"
        >
          Disconnect MongoDB Connector?
        </h2>

        <p className="text-xs sm:text-sm text-stone-500 mt-1.5 leading-relaxed">
          This permanently deletes encrypted credentials for{" "}
          <strong className="text-[#141210]">
            {maskedHost || "your cluster"}
          </strong>{" "}
          {dbName ? `(database: ${dbName})` : ""} and closes pooled BYOS write connections.
          Your existing cluster documents will remain untouched.
        </p>

        <div className="pt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={disconnecting}
            className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-stone-700 hover:bg-[#FFFBF7] cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={disconnecting}
            aria-busy={disconnecting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
          >
            {disconnecting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Disconnecting...</span>
              </>
            ) : (
              <span>Confirm Disconnect</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
