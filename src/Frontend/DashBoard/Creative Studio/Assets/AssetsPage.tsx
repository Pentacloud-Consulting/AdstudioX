"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import AssetsHeader from "./sections/AssetsHeader";
import AssetsArragements, {
  type Asset,
  type AssetType,
} from "./sections/AssetsArragements";

interface ApiAssetItem {
  id: string;
  kind: AssetType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  createdAt: string;
}

function measureFileDimensions(
  file: File
): Promise<{ width: number; height: number; aspectRatio: number } | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        const w = video.videoWidth;
        const h = video.videoHeight;
        cleanup();
        resolve(w > 0 && h > 0 ? { width: w, height: h, aspectRatio: w / h } : null);
      };
      video.onerror = () => {
        cleanup();
        resolve(null);
      };
      video.src = objectUrl;
      return;
    }

    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      cleanup();
      resolve(w > 0 && h > 0 ? { width: w, height: h, aspectRatio: w / h } : null);
    };
    img.onerror = () => {
      cleanup();
      resolve(null);
    };
    img.src = objectUrl;
  });
}

function mapApiAsset(item: ApiAssetItem): Asset {
  return {
    id: item.id,
    type: item.kind,
    originalName: item.originalName,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    previewUrl: item.previewUrl,
    ...(item.width ? { width: item.width } : {}),
    ...(item.height ? { height: item.height } : {}),
    ...(item.aspectRatio ? { aspectRatio: item.aspectRatio } : {}),
    createdAt: item.createdAt,
  };
}

export default function AssetsPage() {
  const [kindFilter, setKindFilter] = useState<"all" | AssetType>("all");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [storageConnected, setStorageConnected] = useState(true);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/creative/assets?kind=${kindFilter}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        storageConnected?: boolean;
        assets?: ApiAssetItem[];
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not load assets.");
      }
      setStorageConnected(data.storageConnected !== false);
      setAssets((data.assets ?? []).map(mapApiAsset));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load assets.");
    } finally {
      setLoading(false);
    }
  }, [kindFilter]);

  useEffect(() => {
    let active = true;
    fetch(`/api/creative/assets?kind=${kindFilter}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then(
        (data: {
          ok?: boolean;
          error?: string;
          storageConnected?: boolean;
          assets?: ApiAssetItem[];
        }) => {
          if (!active) return;
          if (!data.ok) {
            setErrorMsg(data.error || "Could not load assets.");
            return;
          }
          setErrorMsg(null);
          setStorageConnected(data.storageConnected !== false);
          setAssets((data.assets ?? []).map(mapApiAsset));
        }
      )
      .catch((err) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load assets."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kindFilter]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const dims = await measureFileDimensions(file);
      const formData = new FormData();
      formData.append("file", file);
      if (dims) {
        formData.append("width", String(dims.width));
        formData.append("height", String(dims.height));
        formData.append("aspectRatio", String(dims.aspectRatio));
      }

      const res = await fetch("/api/creative/assets", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Upload failed.");
      }
      await loadAssets();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(
          `/api/creative/assets?id=${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
        if (res.ok) {
          await loadAssets();
        }
      } catch {
        // keep UI responsive
      }
    },
    [loadAssets]
  );

  const handleCopy = useCallback((asset: Asset) => {
    const fullUrl = `${window.location.origin}${asset.previewUrl}`;
    void navigator.clipboard.writeText(fullUrl);
    setCopiedId(asset.id);
    setTimeout(() => setCopiedId(null), 1800);
  }, []);

  const handleDimensionsDetected = useCallback(
    (id: string, width: number, height: number) => {
      setAssets((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          if (item.width === width && item.height === height) return item;
          return {
            ...item,
            width,
            height,
            aspectRatio: width / height,
          };
        })
      );
    },
    []
  );

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <AssetsHeader
        uploading={uploading}
        onUpload={handleUpload}
        inputRef={fileInputRef}
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            ["all", "All Assets"],
            ["image", "Images"],
            ["video", "Videos"],
            ["gif", "GIFs"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindFilter(k)}
            className={`px-3.5 py-1.5 rounded-xl border font-semibold cursor-pointer transition-colors ${
              kindFilter === k
                ? "bg-[#EA580C] text-white border-[#EA580C]"
                : "bg-[#FFFBF7] text-stone-600 border-orange-200 hover:border-orange-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!loading && !storageConnected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          MongoDB Storage is disconnected. Connect your MongoDB database under{" "}
          <strong>Storage → MongoDB</strong> to view or upload Creative Assets.
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      <AssetsArragements
        loading={loading}
        assets={assets}
        copiedId={copiedId}
        activeFilter={kindFilter}
        onCopy={handleCopy}
        onDelete={(id) => void handleDelete(id)}
        onDimensionsDetected={handleDimensionsDetected}
        onUploadPrompt={() => fileInputRef.current?.click()}
      />
    </section>
  );
}
