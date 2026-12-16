"use client";

import React from "react";
import { CheckCircle2, Copy, Film, Loader2, Trash2 } from "lucide-react";

export interface CreativeAssetViewItem {
  id: string;
  kind: "image" | "video" | "gif";
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  createdAt: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface AssetsGridProps {
  loading: boolean;
  assets: CreativeAssetViewItem[];
  copiedId: string | null;
  onCopy: (asset: CreativeAssetViewItem) => void;
  onDelete: (id: string) => void;
}

export default function AssetsGrid({
  loading,
  assets,
  copiedId,
  onCopy,
  onDelete,
}: AssetsGridProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        Loading assets...
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-[#141210]">
          No assets uploaded yet
        </p>
        <p className="text-xs text-stone-500">
          Upload Images, Videos, or GIFs above to use across your Meta and LinkedIn campaigns.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {assets.map((asset) => (
        <article
          key={asset.id}
          className="rounded-2xl bg-[#FFFBF7] border border-orange-100 overflow-hidden flex flex-col"
        >
          <div className="h-44 bg-stone-100 flex items-center justify-center overflow-hidden">
            {asset.kind === "video" ? (
              <div className="flex flex-col items-center gap-1 text-stone-500 text-xs">
                <Film className="w-7 h-7 text-[#EA580C]" />
                <span>Video Asset</span>
              </div>
            ) : (
              <img
                src={asset.previewUrl}
                alt={asset.originalName}
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="p-3.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[#141210] truncate">
                {asset.originalName}
              </p>
              <p className="text-stone-500 uppercase text-[10px]">
                {asset.kind} · {formatBytes(asset.sizeBytes)}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onCopy(asset)}
                title="Copy asset URL"
                className="p-2 rounded-lg bg-white border border-orange-200 text-stone-600 hover:text-[#EA580C] cursor-pointer"
              >
                {copiedId === asset.id ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onDelete(asset.id)}
                aria-label="Delete asset"
                className="p-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

