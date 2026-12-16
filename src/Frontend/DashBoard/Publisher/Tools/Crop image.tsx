"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Crop, Loader2, RotateCcw, X, ZoomIn } from "lucide-react";

export interface CropRatioPreset {
  id: string;
  label: string;
  ratio: number | null; // null = original image ratio
}

const RATIO_PRESETS: CropRatioPreset[] = [
  { id: "original", label: "Original", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "3:4", label: "3:4", ratio: 3 / 4 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "1.91:1", label: "1.91:1", ratio: 1.91 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
];

function parseRatioString(ratioStr?: string | null): number | null {
  if (!ratioStr) return null;
  const parts = ratioStr.split(":").map((n) => Number(n.trim()));
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    return parts[0] / parts[1];
  }
  return null;
}

interface CropImageModalProps {
  file: File | null;
  imageUrl?: string | null;
  fileName?: string;
  allowSkip?: boolean;
  lockedRatio?: string | null;
  defaultRatioId?: string;
  onCancel: () => void;
  onSkip?: () => void;
  onConfirm: (croppedFile: File) => void;
}

export default function CropImageModal({
  file,
  imageUrl,
  fileName,
  allowSkip = true,
  lockedRatio,
  defaultRatioId = "original",
  onCancel,
  onSkip,
  onConfirm,
}: CropImageModalProps) {
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1,
    h: 1,
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string>(defaultRatioId);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [exporting, setExporting] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setSrcUrl(url);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setSelectedPresetId(defaultRatioId);
      return () => URL.revokeObjectURL(url);
    }
    if (imageUrl) {
      setSrcUrl(imageUrl);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setSelectedPresetId(defaultRatioId);
      return;
    }
    setSrcUrl(null);
  }, [file, imageUrl, defaultRatioId]);

  const parsedLockedRatio = useMemo(
    () => parseRatioString(lockedRatio),
    [lockedRatio]
  );

  const activeRatio = useMemo(() => {
    if (parsedLockedRatio) return parsedLockedRatio;
    const preset = RATIO_PRESETS.find((p) => p.id === selectedPresetId);
    if (!preset || preset.ratio === null) {
      return naturalSize.w / naturalSize.h || 1;
    }
    return preset.ratio;
  }, [parsedLockedRatio, selectedPresetId, naturalSize]);

  // Compute the crop frame dimensions inside a 420x320 stage
  const frameSize = useMemo(() => {
    const maxW = 420;
    const maxH = 320;
    let w = maxW;
    let h = w / activeRatio;
    if (h > maxH) {
      h = maxH;
      w = h * activeRatio;
    }
    return { w: Math.round(w), h: Math.round(h) };
  }, [activeRatio]);

  // Base cover scale so the image always fills the crop frame at zoom = 1
  const baseScale = useMemo(() => {
    const scaleX = frameSize.w / naturalSize.w;
    const scaleY = frameSize.h / naturalSize.h;
    return Math.max(scaleX, scaleY);
  }, [frameSize, naturalSize]);

  const totalScale = baseScale * zoom;
  const renderedW = naturalSize.w * totalScale;
  const renderedH = naturalSize.h * totalScale;

  const clampOffset = useCallback(
    (nx: number, ny: number) => {
      const maxOffsetX = Math.max(0, (renderedW - frameSize.w) / 2);
      const maxOffsetY = Math.max(0, (renderedH - frameSize.h) / 2);
      return {
        x: Math.min(maxOffsetX, Math.max(-maxOffsetX, nx)),
        y: Math.min(maxOffsetY, Math.max(-maxOffsetY, ny)),
      };
    },
    [renderedW, renderedH, frameSize.w, frameSize.h]
  );

  // Re-clamp offset whenever zoom or aspect ratio changes
  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y));
  }, [clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleApplyCrop = async () => {
    const img = imgRef.current;
    if (!img || !srcUrl) return;
    setExporting(true);

    try {
      // Top-left of the image relative to the crop frame
      const imgLeft = frameSize.w / 2 - renderedW / 2 + offset.x;
      const imgTop = frameSize.h / 2 - renderedH / 2 + offset.y;

      const sx = Math.max(0, -imgLeft / totalScale);
      const sy = Math.max(0, -imgTop / totalScale);
      const sw = Math.min(naturalSize.w - sx, frameSize.w / totalScale);
      const sh = Math.min(naturalSize.h - sy, frameSize.h / totalScale);

      const canvas = document.createElement("canvas");
      const outW = Math.max(1, Math.round(sw));
      const outH = Math.max(1, Math.round(sh));
      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setExporting(false);
        return;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const targetMime =
        file?.type === "image/jpeg" ? "image/jpeg" : "image/png";
      const ext = targetMime === "image/jpeg" ? ".jpg" : ".png";
      const baseName = (file?.name || fileName || "cropped-image").replace(
        /\.[^/.]+$/,
        ""
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, targetMime, 0.92)
      );
      if (!blob) {
        setExporting(false);
        return;
      }

      const croppedFile = new File([blob], `${baseName}${ext}`, {
        type: targetMime,
      });
      onConfirm(croppedFile);
    } finally {
      setExporting(false);
    }
  };

  if (!srcUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-image-modal-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl rounded-[24px] bg-white border border-orange-200 shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFF4EA] border border-orange-200 text-[#EA580C] flex items-center justify-center">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h3
                id="crop-image-modal-title"
                className="text-base font-semibold text-[#141210]"
              >
                Crop Image
              </h3>
              <p className="text-[11px] text-stone-500">
                {parsedLockedRatio
                  ? `Locked to template ratio (${lockedRatio}). Drag to reposition and zoom.`
                  : "Select an aspect ratio, drag to reposition, and zoom to frame."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={onCancel}
            aria-label="Close crop dialog"
            className="p-2 rounded-xl border border-orange-200 text-stone-500 hover:text-[#141210] disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Aspect Ratio Selector or Locked Template Ratio */}
          {parsedLockedRatio ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold">
                Template Ratio: {lockedRatio}
              </span>
              <span className="text-[11px] text-stone-500">
                Matched to your selected template
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {RATIO_PRESETS.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPresetId(preset.id);
                      setZoom(1);
                      setOffset({ x: 0, y: 0 });
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? "bg-[#EA580C] text-white border-[#EA580C]"
                        : "bg-[#FFFBF7] text-stone-600 border-orange-200 hover:border-orange-300"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Crop Stage */}
          <div className="w-full rounded-2xl bg-[#141210]/95 p-4 flex items-center justify-center min-h-[340px]">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: frameSize.w, height: frameSize.h }}
              className="relative overflow-hidden rounded-xl border-2 border-[#EA580C] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] cursor-grab active:cursor-grabbing touch-none select-none bg-black"
            >
              <img
                ref={imgRef}
                src={srcUrl}
                alt={file?.name || fileName || "Crop preview"}
                crossOrigin="anonymous"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                    setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                  }
                }}
                style={{
                  width: renderedW,
                  height: renderedH,
                  left: frameSize.w / 2 - renderedW / 2 + offset.x,
                  top: frameSize.h / 2 - renderedH / 2 + offset.y,
                }}
                className="absolute max-w-none pointer-events-none"
              />

              {/* Rule-of-thirds overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
              >
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/20" />
                ))}
              </div>
            </div>
          </div>

          {/* Zoom & Reset Controls */}
          <div className="flex items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-2.5 flex-1">
              <ZoomIn className="w-4 h-4 text-[#EA580C] shrink-0" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom"
                className="w-full accent-[#EA580C] cursor-pointer"
              />
              <span className="text-xs font-mono text-stone-500 w-10 text-right">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFFBF7] border border-orange-200 text-xs font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-orange-100 bg-[#FFFBF7] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-stone-600 hover:border-orange-300 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>

          {allowSkip && onSkip && (
            <button
              type="button"
              disabled={exporting}
              onClick={onSkip}
              className="px-4 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-[#141210] hover:border-[#EA580C] disabled:opacity-50 cursor-pointer"
            >
              Use Original
            </button>
          )}

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleApplyCrop()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>{exporting ? "Cropping..." : "Apply Crop"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

