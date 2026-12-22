"use client";

import React from "react";
import type {
  DrivePathMapping,
  DrivePathMappingErrors,
} from "../types/drive.types";

interface PathMappingProps {
  pathMapping: DrivePathMapping;
  onChange: React.Dispatch<React.SetStateAction<DrivePathMapping>>;
  errors: DrivePathMappingErrors;
  saving: boolean;
  disabled: boolean;
  rootFolderName: string;
  onSave: () => void;
}

export function PathMapping({
  pathMapping,
  onChange,
  errors,
  saving,
  disabled,
  rootFolderName,
  onSave,
}: PathMappingProps): React.ReactElement {
  const sampleDate = pathMapping.datePartitioning ? "/2026-12-08" : "";
  const rootLabel = rootFolderName || "adstudioX";

  return (
    <section className="py-7">
      <div className="mb-5 flex flex-col gap-1">
        <h2 className="text-base font-bold text-[#141210]">Subfolder Path Mapping</h2>
        <p className="text-xs text-neutral-600">
          Map subfolders inside <code className="font-semibold text-[#EA580C]">{rootLabel}/</code> for drafts, sentiment scores, and campaign reports.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="drive-drafts-folder"
            className="block text-xs font-semibold text-[#141210]"
          >
            Drafts Subfolder
          </label>
          <input
            id="drive-drafts-folder"
            type="text"
            value={pathMapping.draftsFolder}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, draftsFolder: e.target.value }))
            }
            disabled={disabled || saving}
            placeholder="Drafts"
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {errors.draftsFolder && (
            <p className="text-xs font-medium text-red-600">{errors.draftsFolder}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="drive-sentiment-folder"
            className="block text-xs font-semibold text-[#141210]"
          >
            Sentiment Subfolder
          </label>
          <input
            id="drive-sentiment-folder"
            type="text"
            value={pathMapping.sentimentFolder}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, sentimentFolder: e.target.value }))
            }
            disabled={disabled || saving}
            placeholder="Sentiment"
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {errors.sentimentFolder && (
            <p className="text-xs font-medium text-red-600">{errors.sentimentFolder}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="drive-reports-folder"
            className="block text-xs font-semibold text-[#141210]"
          >
            Reports Subfolder
          </label>
          <input
            id="drive-reports-folder"
            type="text"
            value={pathMapping.reportsFolder}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, reportsFolder: e.target.value }))
            }
            disabled={disabled || saving}
            placeholder="Reports"
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {errors.reportsFolder && (
            <p className="text-xs font-medium text-red-600">{errors.reportsFolder}</p>
          )}
        </div>
      </div>

      {/* Date partitioning toggle + Save button on 1 line */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center justify-between rounded-2xl border border-orange-200/60 bg-[#FFF9F4] px-4 py-3">
          <div>
            <p className="text-xs font-bold text-[#141210]">Daily Date Partitioning (YYYY-MM-DD)</p>
            <p className="text-[11px] text-neutral-600">
              Example target:{" "}
              <code className="text-[#EA580C]">
                {rootLabel}/{pathMapping.draftsFolder || "Drafts"}
                {sampleDate}/draft-123.json
              </code>
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={pathMapping.datePartitioning}
            aria-label="Toggle date partitioning"
            disabled={disabled || saving}
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                datePartitioning: !prev.datePartitioning,
              }))
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              pathMapping.datePartitioning ? "bg-[#EA580C]" : "bg-neutral-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                pathMapping.datePartitioning ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onSave}
          disabled={disabled || saving}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DC4C04] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving Paths..." : "Save Folder Mapping"}
        </button>
      </div>
    </section>
  );
}
