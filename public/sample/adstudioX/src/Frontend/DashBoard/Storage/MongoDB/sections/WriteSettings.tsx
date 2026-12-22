"use client";

import React from "react";
import { Loader2, Save } from "lucide-react";
import type {
  WriteSettings as WriteSettingsType,
  WriteSettingsErrors,
} from "../types/mongodb.types";

interface WriteSettingsProps {
  settings: WriteSettingsType;
  errors: WriteSettingsErrors;
  saving: boolean;
  isConfigured: boolean;
  onChange: (next: WriteSettingsType) => void;
  onSave: () => void;
}

const STREAM_TOGGLES: {
  key: "writeDrafts" | "writeSentiment" | "writeReports";
  title: string;
  description: string;
}[] = [
  {
    key: "writeDrafts",
    title: "Save Post Drafts",
    description: "Automatically save post copy and media details.",
  },
  {
    key: "writeSentiment",
    title: "Save Sentiment Scores",
    description: "Automatically save comment mood and feedback results.",
  },
  {
    key: "writeReports",
    title: "Save Campaign Reports",
    description: "Automatically save reach, ROAS, and performance summaries.",
  },
];

export default function WriteSettings({
  settings,
  errors,
  saving,
  isConfigured,
  onChange,
  onSave,
}: WriteSettingsProps): React.ReactElement {
  return (
    <section
      aria-label="Write pipeline settings"
      className="flex flex-col justify-between py-1"
    >
      <div>
        <div className="mb-5">
          <h2 className="text-base font-semibold text-stone-900">
            What to Save & Sync
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Choose which data is automatically sent to your MongoDB database.
          </p>
        </div>

        <div className="space-y-2.5">
          {STREAM_TOGGLES.map((item) => {
            const active = settings[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white px-4 py-3"
              >
                <div>
                  <p className="text-xs font-medium text-stone-900">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-500">
                    {item.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={item.title}
                  onClick={() =>
                    onChange({ ...settings, [item.key]: !settings[item.key] })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    active ? "bg-[#EA580C]" : "bg-stone-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      active ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="mongo-batch-size"
              className="mb-1.5 block text-xs font-medium text-stone-800"
            >
              Records per batch
            </label>
            <input
              id="mongo-batch-size"
              type="number"
              min={1}
              max={1000}
              value={settings.batchSize}
              onChange={(e) =>
                onChange({
                  ...settings,
                  batchSize: Number(e.target.value) || 0,
                })
              }
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-[#EA580C]"
            />
            {errors.batchSize ? (
              <p className="mt-1 text-xs text-red-600">{errors.batchSize}</p>
            ) : (
              <p className="mt-1 text-[11px] text-stone-500">
                How many items to save at once (1–1000).
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="mongo-retry-count"
              className="mb-1.5 block text-xs font-medium text-stone-800"
            >
              Retry attempts
            </label>
            <input
              id="mongo-retry-count"
              type="number"
              min={0}
              max={10}
              value={settings.retryCount}
              onChange={(e) =>
                onChange({
                  ...settings,
                  retryCount: Number(e.target.value) || 0,
                })
              }
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-[#EA580C]"
            />
            {errors.retryCount ? (
              <p className="mt-1 text-xs text-red-600">{errors.retryCount}</p>
            ) : (
              <p className="mt-1 text-[11px] text-stone-500">
                Retries if a save fails (0–10).
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={!isConfigured || saving}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-[#EA580C] hover:text-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA580C]" />
          ) : (
            <Save className="h-3.5 w-3.5 text-[#EA580C]" />
          )}
          <span>{saving ? "Saving..." : "Save Sync Settings"}</span>
        </button>
      </div>
    </section>
  );
}
