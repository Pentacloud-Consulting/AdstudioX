"use client";

import React from "react";
import { Loader2, Save } from "lucide-react";
import type {
  CollectionMapping as CollectionMappingType,
  CollectionMappingErrors,
} from "../types/mongodb.types";

interface CollectionMappingProps {
  mapping: CollectionMappingType;
  errors: CollectionMappingErrors;
  saving: boolean;
  isConfigured: boolean;
  onChange: (next: CollectionMappingType) => void;
  onSave: () => void;
}

const FIELDS: {
  key: keyof CollectionMappingType;
  label: string;
  helper: string;
}[] = [
  {
    key: "postDrafts",
    label: "Post Drafts",
    helper: "Saves your scheduled and AI-written post drafts.",
  },
  {
    key: "sentimentScores",
    label: "Sentiment Scores",
    helper: "Saves comment mood and feedback analysis.",
  },
  {
    key: "reports",
    label: "Reports",
    helper: "Saves your campaign performance summaries.",
  },
];

export default function CollectionMapping({
  mapping,
  errors,
  saving,
  isConfigured,
  onChange,
  onSave,
}: CollectionMappingProps): React.ReactElement {
  return (
    <section
      aria-label="Collection mapping"
      className="flex flex-col justify-between py-1"
    >
      <div>
        <div className="mb-5">
          <h2 className="text-base font-semibold text-stone-900">
            Where to Save Your Data
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Choose the collection names inside your MongoDB database.
          </p>
        </div>

        <div className="space-y-4">
          {FIELDS.map((field) => {
            const err = errors[field.key];
            return (
              <div key={field.key}>
                <label
                  htmlFor={`mongo-col-${field.key}`}
                  className="mb-1.5 block text-xs font-medium text-stone-800"
                >
                  {field.label}
                </label>
                <input
                  id={`mongo-col-${field.key}`}
                  type="text"
                  value={mapping[field.key]}
                  onChange={(e) =>
                    onChange({ ...mapping, [field.key]: e.target.value })
                  }
                  className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-[#EA580C]"
                />
                {err ? (
                  <p className="mt-1 text-xs text-red-600">{err}</p>
                ) : (
                  <p className="mt-1 text-[11px] text-stone-500">
                    {field.helper}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <span className="text-[11px] text-stone-500">
          {isConfigured
            ? "Applies to all new data saved."
            : "Connect your database above before saving."}
        </span>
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
          <span>{saving ? "Saving..." : "Save Names"}</span>
        </button>
      </div>
    </section>
  );
}
