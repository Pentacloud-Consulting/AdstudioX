"use client";

import React from "react";
import { FolderTree, Loader2, Save } from "lucide-react";
import type {
  GcpPathMapping,
  GcpPathMappingErrors,
  GcsFileFormat,
} from "../types/gcp.types";

interface PathMappingProps {
  mapping: GcpPathMapping;
  fileFormat: GcsFileFormat;
  errors: GcpPathMappingErrors;
  saving: boolean;
  isConfigured: boolean;
  onChange: (next: GcpPathMapping) => void;
  onSave: () => void;
}

function cleanSegment(value: string): string {
  const trimmed = value.trim().replace(/^\/+/, "").replace(/\/{2,}/g, "/");
  if (!trimmed) return "";
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

export default function PathMapping({
  mapping,
  fileFormat,
  errors,
  saving,
  isConfigured,
  onChange,
  onSave,
}: PathMappingProps) {
  const ext = fileFormat === "jsonl" ? "jsonl" : "json";
  const base = cleanSegment(mapping.basePrefix);

  const FIELDS: {
    key: keyof GcpPathMapping;
    label: string;
    preview: string;
  }[] = [
    {
      key: "basePrefix",
      label: "Base Folder Prefix",
      preview: `gs://<bucket>/${base}`,
    },
    {
      key: "draftsPrefix",
      label: "Post Drafts Prefix",
      preview: `${base}${cleanSegment(mapping.draftsPrefix)}2026/12/08/{id}.${ext}`,
    },
    {
      key: "sentimentPrefix",
      label: "Sentiment Scores Prefix",
      preview: `${base}${cleanSegment(mapping.sentimentPrefix)}2026/12/08/{id}.${ext}`,
    },
    {
      key: "reportsPrefix",
      label: "Aggregated Reports Prefix",
      preview: `${base}${cleanSegment(mapping.reportsPrefix)}2026/12/08/{id}.${ext}`,
    },
  ];

  return (
    <section
      aria-label="GCS path mapping"
      className="flex flex-col justify-between py-1"
    >
      <div>
        <div className="pb-4 border-b border-orange-100">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
            <FolderTree className="w-3.5 h-3.5" />
            <span>Path Mapping</span>
          </span>
          <h2 className="text-base font-semibold text-[#141210] mt-1">
            GCS Object Prefixes &amp; Live Pattern
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Objects are partitioned by UTC date (`YYYY/MM/DD`) in your bucket.
          </p>
        </div>

        <div className="space-y-3.5 pt-5">
          {FIELDS.map((field) => {
            const err = errors[field.key];
            return (
              <div key={field.key}>
                <label
                  htmlFor={`gcp-path-${field.key}`}
                  className="block text-xs font-semibold text-[#141210] mb-1"
                >
                  {field.label}
                </label>
                <input
                  id={`gcp-path-${field.key}`}
                  type="text"
                  value={mapping[field.key]}
                  onChange={(e) =>
                    onChange({ ...mapping, [field.key]: e.target.value })
                  }
                  aria-invalid={Boolean(err)}
                  className={`w-full rounded-xl bg-[#FFFBF7] border px-3.5 py-2 text-sm text-[#141210] outline-none transition-all ${
                    err
                      ? "border-red-400 focus:border-red-500 focus:bg-white"
                      : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
                  }`}
                />
                {err ? (
                  <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
                    {err}
                  </p>
                ) : (
                  <p className="text-[11px] text-stone-500 mt-1 truncate">
                    Preview: <span className="text-[#EA580C]">{field.preview}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-5 flex items-center justify-between gap-3">
        {!isConfigured && (
          <span className="text-[11px] text-stone-400">
            Save a GCS connection first to persist custom prefixes.
          </span>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !isConfigured}
          aria-busy={saving}
          className="ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {saving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Save Paths</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
