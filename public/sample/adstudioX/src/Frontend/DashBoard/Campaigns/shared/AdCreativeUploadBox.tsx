"use client";

import React, { useState } from "react";
import { Film, ImageIcon, Loader2, Trash2, UploadCloud } from "lucide-react";

export interface CreativeMediaOption {
  id: string;
  kind: "image" | "video" | "gif";
  originalName: string;
  previewUrl: string;
}

interface AdCreativeUploadBoxProps {
  assets: CreativeMediaOption[];
  selectedAssetId: string;
  onSelectAsset: (assetId: string) => void;
  onAssetUploaded: (asset: CreativeMediaOption) => void;
}

export default function AdCreativeUploadBox({
  assets,
  selectedAssetId,
  onSelectAsset,
  onAssetUploaded,
}: AdCreativeUploadBoxProps) {
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selected = assets.find((a) => a.id === selectedAssetId) ?? null;

  const uploadFile = async (file: File) => {
    setUploading(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/creative/assets", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        asset?: CreativeMediaOption;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.asset) {
        throw new Error(json.error || "Upload failed.");
      }
      onAssetUploaded(json.asset);
      onSelectAsset(json.asset.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not upload creative file."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void uploadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[#141210]">
          Ad Creative (Upload Video or Image)
        </span>
        {selected && (
          <button
            type="button"
            onClick={() => onSelectAsset("")}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Clear media
          </button>
        )}
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-colors cursor-pointer ${
          dragging
            ? "border-[#EA580C] bg-orange-50/70"
            : "border-orange-300/80 bg-[#FFFBF7] hover:border-[#EA580C] hover:bg-[#FFF9F4]"
        }`}
      >
        <input
          type="file"
          accept="video/mp4,video/quicktime,image/jpeg,image/png,image/webp,image/gif"
          disabled={uploading}
          onChange={handleFileInput}
          className="sr-only"
        />

        <span className="w-11 h-11 rounded-2xl bg-white border border-orange-200 text-[#EA580C] flex items-center justify-center shadow-xs">
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <UploadCloud className="w-5 h-5" />
          )}
        </span>

        {uploading ? (
          <p className="font-semibold text-[#EA580C]">
            Uploading Ad Creative...
          </p>
        ) : (
          <div className="space-y-1">
            <p className="font-semibold text-[#141210]">
              Click to upload Ad Video or Image{" "}
              <span className="text-[#EA580C]">or drag &amp; drop here</span>
            </p>
            <p className="text-[11px] text-stone-500">
              Supports MP4, MOV (Reels / Feed Video), JPG, PNG, WebP, GIF
            </p>
          </div>
        )}
      </label>

      {errorMsg && (
        <p role="alert" className="text-[11px] text-red-600 font-medium">
          {errorMsg}
        </p>
      )}

      {selected && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[11px] text-emerald-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#141210] overflow-hidden flex items-center justify-center shrink-0">
              {selected.kind === "video" ? (
                <Film className="w-4 h-4 text-orange-400" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.previewUrl}
                  alt={selected.originalName}
                  className="w-full h-full object-cover"
                />
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium truncate">
              {selected.kind !== "video" && (
                <ImageIcon className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
              )}
              <span className="truncate">{selected.originalName}</span>
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 uppercase font-bold text-[10px] text-emerald-700 shrink-0">
            {selected.kind}
          </span>
        </div>
      )}

      {assets.length > 0 && (
        <div className="pt-0.5">
          <label
            htmlFor="creative-library-select"
            className="block text-[11px] font-medium text-stone-500 mb-1.5"
          >
            Or select from existing Creative Studio Assets:
          </label>
          <select
            id="creative-library-select"
            value={selectedAssetId}
            onChange={(e) => onSelectAsset(e.target.value)}
            className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 text-xs outline-none focus:border-[#EA580C]"
          >
            <option value="">No media creative selected</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.kind.toUpperCase()}] {a.originalName}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

