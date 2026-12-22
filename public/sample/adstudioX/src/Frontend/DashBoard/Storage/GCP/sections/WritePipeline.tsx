"use client";

import CustomSelect from "../../CustomSelect";

import React from "react";
import { Loader2, Save, SlidersHorizontal } from "lucide-react";
import type {
  GcpWritePipeline,
  GcpWritePipelineErrors,
} from "../types/gcp.types";

interface WritePipelineProps {
  pipeline: GcpWritePipeline;
  errors: GcpWritePipelineErrors;
  saving: boolean;
  isConfigured: boolean;
  onChange: (next: GcpWritePipeline) => void;
  onSave: () => void;
}

const STREAM_TOGGLES: {
  key: "writeDrafts" | "writeSentiment" | "writeReports";
  title: string;
  description: string;
}[] = [
  {
    key: "writeDrafts",
    title: "Stream Post Drafts",
    description: "Write campaign copy & media metadata directly to GCS.",
  },
  {
    key: "writeSentiment",
    title: "Stream Sentiment Scores",
    description: "Write LLM comment classifications directly to GCS.",
  },
  {
    key: "writeReports",
    title: "Stream Aggregated Reports",
    description: "Write cross-channel performance snapshots to GCS.",
  },
];

export default function WritePipeline({
  pipeline,
  errors,
  saving,
  isConfigured,
  onChange,
  onSave,
}: WritePipelineProps) {
  return (
    <section
      aria-label="GCS write pipeline settings"
      className="flex flex-col justify-between py-1"
    >
      <div>
        <div className="pb-4 border-b border-orange-100">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Write Pipeline</span>
          </span>
          <h2 className="text-base font-semibold text-[#141210] mt-1">
            Format, Retries &amp; Cloud KMS Encryption
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Configure file format, batch sizing, and Google-managed vs CMEK encryption.
          </p>
        </div>

        <div className="space-y-3 pt-5">
          {STREAM_TOGGLES.map((toggle) => {
            const checked = pipeline[toggle.key];
            return (
              <div
                key={toggle.key}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#FFFBF7] border border-orange-100 px-4 py-3"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#141210]">
                    {toggle.title}
                  </span>
                  <span className="block text-[11px] text-stone-500">
                    {toggle.description}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={toggle.title}
                  onClick={() =>
                    onChange({ ...pipeline, [toggle.key]: !checked })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    checked
                      ? "bg-[#EA580C] border-[#EA580C]"
                      : "bg-stone-200 border-stone-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      checked ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            );
          })}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label
                htmlFor="gcp-file-format"
                className="block text-xs font-semibold text-[#141210] mb-1"
              >
                File Format
              </label>
              <CustomSelect
                id="gcp-file-format"
                value={pipeline.fileFormat}
                options={[
                  { value: "json", label: "JSON (.json)" },
                  { value: "jsonl", label: "JSON Lines (.jsonl)" },
                ]}
                onChange={(val) =>
                  onChange({
                    ...pipeline,
                    fileFormat: val as "json" | "jsonl",
                  })
                }
                ariaLabel="File Format"
              />
            </div>

            <div>
              <label
                htmlFor="gcp-batch-size"
                className="block text-xs font-semibold text-[#141210] mb-1"
              >
                Batch Size
              </label>
              <input
                id="gcp-batch-size"
                type="number"
                min={1}
                max={1000}
                value={pipeline.batchSize}
                onChange={(e) =>
                  onChange({
                    ...pipeline,
                    batchSize: Number.parseInt(e.target.value || "1", 10),
                  })
                }
                aria-invalid={Boolean(errors.batchSize)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] focus:bg-white px-3 py-2 text-sm text-[#141210] outline-none"
              />
              {errors.batchSize && (
                <p role="alert" className="text-[11px] text-red-600 mt-1">
                  {errors.batchSize}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="gcp-retry-count"
                className="block text-xs font-semibold text-[#141210] mb-1"
              >
                Retry Count
              </label>
              <input
                id="gcp-retry-count"
                type="number"
                min={0}
                max={10}
                value={pipeline.retryCount}
                onChange={(e) =>
                  onChange({
                    ...pipeline,
                    retryCount: Number.parseInt(e.target.value || "0", 10),
                  })
                }
                aria-invalid={Boolean(errors.retryCount)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] focus:bg-white px-3 py-2 text-sm text-[#141210] outline-none"
              />
              {errors.retryCount && (
                <p role="alert" className="text-[11px] text-red-600 mt-1">
                  {errors.retryCount}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label
                htmlFor="gcp-encryption-mode"
                className="block text-xs font-semibold text-[#141210] mb-1"
              >
                Object Encryption
              </label>
              <CustomSelect
                id="gcp-encryption-mode"
                value={pipeline.encryptionMode}
                options={[
                  { value: "google_managed", label: "Google-managed (Default)" },
                  { value: "cmek", label: "Customer-managed (CMEK / Cloud KMS)" },
                ]}
                onChange={(val) =>
                  onChange({
                    ...pipeline,
                    encryptionMode: val as "google_managed" | "cmek",
                  })
                }
                ariaLabel="Object Encryption"
              />
            </div>

            {pipeline.encryptionMode === "cmek" && (
              <div>
                <label
                  htmlFor="gcp-kms-key"
                  className="block text-xs font-semibold text-[#141210] mb-1"
                >
                  Cloud KMS Key Name (optional)
                </label>
                <input
                  id="gcp-kms-key"
                  type="text"
                  value={pipeline.kmsKeyName}
                  onChange={(e) =>
                    onChange({ ...pipeline, kmsKeyName: e.target.value })
                  }
                  placeholder="projects/.../locations/.../keyRings/.../cryptoKeys/..."
                  aria-invalid={Boolean(errors.kmsKeyName)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] focus:bg-white px-3 py-2 text-xs text-[#141210] outline-none"
                />
                {errors.kmsKeyName && (
                  <p role="alert" className="text-[11px] text-red-600 mt-1">
                    {errors.kmsKeyName}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="pt-5 flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !isConfigured}
          aria-busy={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {saving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Save Write Pipeline</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
