"use client";

import React from "react";
import CustomSelect from "../../CustomSelect";
import type {
  DriveFileFormat,
  DriveWritePipeline,
  DriveWritePipelineErrors,
} from "../types/drive.types";

interface WritePipelineProps {
  pipeline: DriveWritePipeline;
  onChange: React.Dispatch<React.SetStateAction<DriveWritePipeline>>;
  errors: DriveWritePipelineErrors;
  saving: boolean;
  disabled: boolean;
  onSave: () => void;
}

export function WritePipeline({
  pipeline,
  onChange,
  errors,
  saving,
  disabled,
  onSave,
}: WritePipelineProps): React.ReactElement {
  const streams: Array<{
    key: "writeDrafts" | "writeSentiment" | "writeReports";
    title: string;
    desc: string;
  }> = [
    {
      key: "writeDrafts",
      title: "Post Drafts",
      desc: "Export generated social copy, hook variants, and scheduled metadata.",
    },
    {
      key: "writeSentiment",
      title: "Sentiment Scores",
      desc: "Stream audience polarity and comment sentiment snapshots.",
    },
    {
      key: "writeReports",
      title: "Aggregated Reports",
      desc: "Archive campaign-level engagement & attribution summaries.",
    },
  ];

  return (
    <section className="py-7">
      <div className="mb-5">
        <h2 className="text-base font-bold text-[#141210]">Write Pipeline Settings</h2>
        <p className="text-xs text-neutral-600">
          Choose which data streams flush to your Google Drive, output serialization format, and retry behavior.
        </p>
      </div>

      {/* Stream Toggles */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {streams.map((stream) => {
          const active = pipeline[stream.key];
          return (
            <div
              key={stream.key}
              className="flex items-start justify-between gap-3 rounded-2xl border border-orange-200/60 bg-[#FFF9F4] p-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#141210]">{stream.title}</p>
                <p className="text-[11px] leading-relaxed text-neutral-600">{stream.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={active}
                aria-label={`Toggle ${stream.title}`}
                disabled={disabled || saving}
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    [stream.key]: !prev[stream.key],
                  }))
                }
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  active ? "bg-[#EA580C]" : "bg-neutral-300"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    active ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Format, Batch Size, Retry Count */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="drive-file-format"
            className="block text-xs font-semibold text-[#141210]"
          >
            File Format
          </label>
          <CustomSelect
            id="drive-file-format"
            value={pipeline.fileFormat}
            options={[
              { value: "json", label: "JSON (Pretty / Structured Object)" },
              { value: "jsonl", label: "JSONL (Newline-Delimited Stream)" },
            ]}
            onChange={(val) =>
              onChange((prev) => ({
                ...prev,
                fileFormat: val as DriveFileFormat,
              }))
            }
            disabled={disabled || saving}
            ariaLabel="File Format"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="drive-batch-size"
            className="block text-xs font-semibold text-[#141210]"
          >
            Batch Size (1 – 1000)
          </label>
          <input
            id="drive-batch-size"
            type="number"
            min={1}
            max={1000}
            value={pipeline.batchSize}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                batchSize: Number(e.target.value) || 1,
              }))
            }
            disabled={disabled || saving}
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {errors.batchSize && (
            <p className="text-xs font-medium text-red-600">{errors.batchSize}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="drive-retry-count"
            className="block text-xs font-semibold text-[#141210]"
          >
            Retry Attempts (0 – 10)
          </label>
          <input
            id="drive-retry-count"
            type="number"
            min={0}
            max={10}
            value={pipeline.retryCount}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                retryCount: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            disabled={disabled || saving}
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {errors.retryCount && (
            <p className="text-xs font-medium text-red-600">{errors.retryCount}</p>
          )}
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={disabled || saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DC4C04] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving Pipeline..." : "Save Write Pipeline"}
        </button>
      </div>
    </section>
  );
}
