"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Copy, Loader2, Play, Trash2, UploadCloud } from "lucide-react";

export type AssetType = "image" | "video" | "gif";

export interface Asset {
  id: string;
  type: AssetType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  createdAt: string;
}

const MASONRY_GAP = 16;
const FOOTER_HEIGHT = 68;
const DEFAULT_ASPECT_RATIO = 4 / 3;

function getColumnCount(width: number): number {
  if (width < 480) return 1;
  if (width < 768) return 2;
  if (width < 1100) return 3;
  if (width < 1500) return 4;
  return 5;
}

function getAssetAspectRatio(asset: Asset): number {
  if (asset.width && asset.height && asset.width > 0 && asset.height > 0) {
    return asset.width / asset.height;
  }
  if (asset.aspectRatio && asset.aspectRatio > 0) {
    return asset.aspectRatio;
  }
  return DEFAULT_ASPECT_RATIO;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function useMasonryColumns(
  assets: Asset[],
  columnCount: number,
  containerWidth: number
): Asset[][] {
  return useMemo(() => {
    const safeCols = Math.max(1, columnCount);
    const columns: Asset[][] = Array.from({ length: safeCols }, () => []);
    const heights = new Array<number>(safeCols).fill(0);

    const effectiveWidth =
      containerWidth > 0
        ? Math.max(160, (containerWidth - MASONRY_GAP * (safeCols - 1)) / safeCols)
        : 260;

    for (const asset of assets) {
      let shortestIndex = 0;
      for (let i = 1; i < safeCols; i++) {
        if (heights[i] < heights[shortestIndex]) {
          shortestIndex = i;
        }
      }

      const ratio = getAssetAspectRatio(asset);
      const estimatedMediaHeight = effectiveWidth / ratio;
      columns[shortestIndex].push(asset);
      heights[shortestIndex] += estimatedMediaHeight + FOOTER_HEIGHT + MASONRY_GAP;
    }

    return columns;
  }, [assets, columnCount, containerWidth]);
}

interface AssetCardProps {
  asset: Asset;
  isCopied: boolean;
  onCopy: (asset: Asset) => void;
  onDelete: (id: string) => void;
  onDimensionsDetected: (id: string, width: number, height: number) => void;
}

const AssetCard = memo(function AssetCard({
  asset,
  isCopied,
  onCopy,
  onDelete,
  onDimensionsDetected,
}: AssetCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const ratio = getAssetAspectRatio(asset);
  const aspectStyle: React.CSSProperties =
    asset.width && asset.height
      ? { aspectRatio: `${asset.width} / ${asset.height}` }
      : { aspectRatio: String(ratio) };

  useEffect(() => {
    if (asset.type !== "video") return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.45 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [asset.type]);

  useEffect(() => {
    if (asset.type !== "video") return;
    const video = videoRef.current;
    if (!video) return;

    if (hovered || inView) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [asset.type, hovered, inView]);

  useEffect(() => {
    if (asset.type === "video") {
      const vid = videoRef.current;
      if (vid && vid.readyState >= 1) {
        setLoaded(true);
        if (
          vid.videoWidth > 0 &&
          vid.videoHeight > 0 &&
          (!asset.width || !asset.height)
        ) {
          onDimensionsDetected(asset.id, vid.videoWidth, vid.videoHeight);
        }
      }
      return;
    }

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
      if (!asset.width || !asset.height) {
        onDimensionsDetected(asset.id, img.naturalWidth, img.naturalHeight);
      }
    }
  }, [asset.id, asset.type, asset.width, asset.height, onDimensionsDetected]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setLoaded(true);
    const img = e.currentTarget;
    if (
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      (!asset.width || !asset.height)
    ) {
      onDimensionsDetected(asset.id, img.naturalWidth, img.naturalHeight);
    }
  };

  const handleVideoMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    setLoaded(true);
    const vid = e.currentTarget;
    if (
      vid.videoWidth > 0 &&
      vid.videoHeight > 0 &&
      (!asset.width || !asset.height)
    ) {
      onDimensionsDetected(asset.id, vid.videoWidth, vid.videoHeight);
    }
  };

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group rounded-2xl bg-[#FFFBF7] border border-orange-100 overflow-hidden flex flex-col transition-all duration-200 hover:scale-[1.02] hover:shadow-[0_14px_30px_-14px_rgba(234,88,12,0.22)]"
    >
      <div
        ref={containerRef}
        style={aspectStyle}
        className="relative w-full overflow-hidden rounded-t-2xl bg-[#FFF4EA]"
      >
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-gradient-to-br from-orange-50 via-[#FFF4EA] to-orange-100/80"
          />
        )}

        {asset.type === "video" ? (
          <>
            <video
              ref={videoRef}
              src={asset.previewUrl}
              muted
              loop
              playsInline
              preload="metadata"
              onLoadedMetadata={handleVideoMetadata}
              onCanPlay={() => setLoaded(true)}
              className={`w-full h-full object-contain block transition-opacity duration-300 ${
                loaded ? "opacity-100" : "opacity-0"
              }`}
            />
            <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#141210]/75 text-white text-[10px] font-semibold tracking-wide backdrop-blur-sm">
              <Play className="w-2.5 h-2.5 fill-current" />
              VIDEO
            </span>
          </>
        ) : (
          <>
            <img
              ref={imgRef}
              src={asset.previewUrl}
              alt={asset.originalName}
              loading="lazy"
              decoding="async"
              onLoad={handleImageLoad}
              onError={() => setLoaded(true)}
              className={`w-full h-full object-contain block transition-opacity duration-300 ${
                loaded ? "opacity-100" : "opacity-0"
              }`}
            />
            {asset.type === "gif" && (
              <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center px-2 py-0.5 rounded-full bg-[#EA580C]/90 text-white text-[10px] font-semibold tracking-wide shadow-sm">
                GIF
              </span>
            )}
          </>
        )}
      </div>

      <div className="h-[68px] px-3.5 py-3 flex items-center justify-between gap-2 text-xs shrink-0 bg-[#FFFBF7]">
        <div className="min-w-0">
          <p className="font-semibold text-[#141210] truncate">
            {asset.originalName}
          </p>
          <p className="text-stone-500 uppercase text-[10px] mt-0.5">
            {asset.type} · {formatBytes(asset.sizeBytes)}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onCopy(asset)}
            title="Copy asset URL"
            className="p-2 rounded-lg bg-white border border-orange-200 text-stone-600 hover:text-[#EA580C] cursor-pointer transition-colors"
          >
            {isCopied ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onDelete(asset.id)}
            aria-label="Delete asset"
            className="p-2 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
});

interface AssetsArragementsProps {
  loading: boolean;
  assets: Asset[];
  copiedId: string | null;
  activeFilter?: string;
  onCopy: (asset: Asset) => void;
  onDelete: (id: string) => void;
  onDimensionsDetected: (id: string, width: number, height: number) => void;
  onUploadPrompt?: () => void;
}

export default function AssetsArragements({
  loading,
  assets,
  copiedId,
  activeFilter,
  onCopy,
  onDelete,
  onDimensionsDetected,
  onUploadPrompt,
}: AssetsArragementsProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(1120);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (typeof width === "number" && width > 0) {
        setContainerWidth(width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const columnCount = getColumnCount(containerWidth);
  const columns = useMasonryColumns(assets, columnCount, containerWidth);

  if (loading) {
    return (
      <div
        ref={wrapperRef}
        className="flex items-center gap-2 py-8 text-sm text-stone-500"
      >
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        Loading assets...
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div
        ref={wrapperRef}
        className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-10 text-center space-y-3"
      >
        <p className="text-sm font-semibold text-[#141210]">
          No assets uploaded yet
        </p>
        <p className="text-xs text-stone-500 max-w-md mx-auto">
          Upload Images, Videos, or GIFs to arrange them automatically in your BYOS media library.
        </p>
        {onUploadPrompt && (
          <button
            type="button"
            onClick={onUploadPrompt}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.4)] cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Upload Asset
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      key={activeFilter ?? "all"}
      className="w-full overflow-x-hidden transition-opacity duration-200"
    >
      <div className="flex items-start gap-4 w-full">
        {columns.map((columnAssets, colIndex) => (
          <div key={colIndex} className="flex-1 min-w-0 flex flex-col gap-4">
            {columnAssets.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                isCopied={copiedId === asset.id}
                onCopy={onCopy}
                onDelete={onDelete}
                onDimensionsDetected={onDimensionsDetected}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

