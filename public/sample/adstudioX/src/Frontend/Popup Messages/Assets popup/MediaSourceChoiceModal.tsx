"use client";

import React from "react";
import { FolderHeart, UploadCloud, X } from "lucide-react";

interface MediaSourceChoiceModalProps {
  open: boolean;
  onClose: () => void;
  onChooseUpload: () => void;
  onChooseAssets: () => void;
}

export default function MediaSourceChoiceModal({
  open,
  onClose,
  onChooseUpload,
  onChooseAssets,
}: MediaSourceChoiceModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-source-choice-title"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-[24px] bg-white border border-orange-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-100">
          <div>
            <h3
              id="media-source-choice-title"
              className="text-base font-semibold text-[#141210]"
            >
              Add Media to Post
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Choose whether to upload from your device or pick from Assets Library.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media source dialog"
            className="p-2 rounded-xl border border-orange-200 text-stone-500 hover:text-[#141210] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={onChooseUpload}
            className="group rounded-2xl border border-orange-200 bg-[#FFFBF7] hover:border-[#EA580C] hover:bg-[#FFF4EA] p-4 text-left transition-all cursor-pointer space-y-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#EA580C] to-[#F97316] text-white flex items-center justify-center shadow-sm">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#141210] group-hover:text-[#EA580C]">
                Upload Media
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Pick a new image, video, or GIF from your device.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onChooseAssets}
            className="group rounded-2xl border border-orange-200 bg-[#FFFBF7] hover:border-[#EA580C] hover:bg-[#FFF4EA] p-4 text-left transition-all cursor-pointer space-y-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-white border border-orange-200 text-[#EA580C] flex items-center justify-center shadow-sm">
              <FolderHeart className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#141210] group-hover:text-[#EA580C]">
                Assets Library
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Reuse saved images, videos, or GIFs from Creative Studio.
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

