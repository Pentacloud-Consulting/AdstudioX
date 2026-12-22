"use client";

import React from "react";
import { Image as ImageIcon, Loader2, UploadCloud } from "lucide-react";

interface AssetsHeaderProps {
  uploading: boolean;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export default function AssetsHeader({
  uploading,
  onUpload,
  inputRef,
}: AssetsHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
      <div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
          <ImageIcon className="w-3 h-3" />
          Creative Studio · BYOS Media
        </span>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
          Assets Library
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Upload and manage Images, Videos, and GIFs wired directly to your BYOS storage.
        </p>
      </div>

      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer shrink-0">
        {uploading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <UploadCloud className="w-4 h-4" />
        )}
        <span>{uploading ? "Uploading..." : "Upload Asset"}</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*,.gif"
          onChange={onUpload}
          disabled={uploading}
          className="hidden"
        />
      </label>
    </header>
  );
}

