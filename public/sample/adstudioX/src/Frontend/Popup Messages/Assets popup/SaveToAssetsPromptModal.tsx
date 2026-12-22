"use client";

import React from "react";
import { Check, FolderPlus, Loader2, X } from "lucide-react";

export interface PendingAssetsPromptItem {
  id: string;
  originalName: string;
  mimeType: string;
  mediaType: "image" | "video";
  previewUrl: string;
}

function getReadableKind(item: PendingAssetsPromptItem): "Image" | "Video" | "GIF" {
  if (
    item.mimeType.toLowerCase() === "image/gif" ||
    item.originalName.toLowerCase().endsWith(".gif")
  ) {
    return "GIF";
  }
  return item.mediaType === "video" ? "Video" : "Image";
}

interface SaveToAssetsPromptModalProps {
  items: PendingAssetsPromptItem[];
  saving: boolean;
  onSaveToAssets: () => void;
  onPostOnly: () => void;
}

export default function SaveToAssetsPromptModal({
  items,
  saving,
  onSaveToAssets,
  onPostOnly,
}: SaveToAssetsPromptModalProps) {
  if (items.length === 0) return null;

  const first = items[0];
  const kindLabel =
    items.length === 1 ? getReadableKind(first) : `${items.length} Media Items`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-to-assets-title"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-[24px] bg-white border border-orange-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFF4EA] border border-orange-200 text-[#EA580C] flex items-center justify-center">
              <FolderPlus className="w-4 h-4" />
            </div>
            <h3
              id="save-to-assets-title"
              className="text-base font-semibold text-[#141210]"
            >
              Save to Assets Library?
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onPostOnly}
            aria-label="Dismiss save to assets prompt"
            className="p-2 rounded-xl border border-orange-200 text-stone-500 hover:text-[#141210] disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-stone-600 leading-relaxed">
            Would you like to add this{" "}
            <span className="font-semibold text-[#141210]">{kindLabel}</span> to your{" "}
            <span className="font-semibold text-[#EA580C]">
              Creative Studio → Assets Library
            </span>{" "}
            as well so you can reuse it in future campaigns?
          </p>

          <div className="rounded-2xl border border-orange-100 bg-[#FFFBF7] p-3 flex items-center gap-3">
            <div className="w-14 h-14 rounded-xl bg-[#FFF4EA] overflow-hidden shrink-0 flex items-center justify-center">
              {first.mediaType === "video" ? (
                <video
                  src={first.previewUrl}
                  muted
                  preload="metadata"
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={first.previewUrl}
                  alt={first.originalName}
                  className="w-full h-full object-contain"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#141210] truncate">
                {first.originalName}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {items.length > 1
                  ? `+ ${items.length - 1} more uploaded file(s)`
                  : kindLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onPostOnly}
              className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-stone-600 hover:border-orange-300 disabled:opacity-50 cursor-pointer"
            >
              No, Only This Post
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSaveToAssets}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{saving ? "Saving..." : "Yes, Add to Assets"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

