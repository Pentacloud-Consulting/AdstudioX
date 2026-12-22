"use client";

import React from "react";
import { Loader2, Plus } from "lucide-react";

export interface AspectPresetItem {
  id: string;
  channel: "facebook" | "instagram" | "linkedin";
  label: string;
  aspectRatio: string;
  dimensions: string;
  recommendedFor: string;
}

interface TemplateBuilderFormProps {
  presets: AspectPresetItem[];
  name: string;
  formChannel: "facebook" | "instagram" | "linkedin";
  presetId: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
  saving: boolean;
  onNameChange: (val: string) => void;
  onChannelChange: (val: "facebook" | "instagram" | "linkedin") => void;
  onPresetChange: (val: string) => void;
  onHeadlineChange: (val: string) => void;
  onBodyCopyChange: (val: string) => void;
  onCtaChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function TemplateBuilderForm({
  presets,
  name,
  formChannel,
  presetId,
  headline,
  bodyCopy,
  ctaLabel,
  saving,
  onNameChange,
  onChannelChange,
  onPresetChange,
  onHeadlineChange,
  onBodyCopyChange,
  onCtaChange,
  onSubmit,
}: TemplateBuilderFormProps) {
  const channelPresets = presets.filter((p) => p.channel === formChannel);
  const activePreset =
    channelPresets.find((p) => p.id === presetId) ?? channelPresets[0];

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-5 grid grid-cols-1 lg:grid-cols-3 gap-6"
    >
      <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            Template Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="e.g. IG Carousel Promo"
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          />
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            Target Channel
          </label>
          <select
            value={formChannel}
            onChange={(e) => {
              const next = e.target.value as
                | "facebook"
                | "instagram"
                | "linkedin";
              onChannelChange(next);
              const firstPreset = presets.find((p) => p.channel === next);
              if (firstPreset) onPresetChange(firstPreset.id);
            }}
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          >
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="linkedin">LinkedIn</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            Aspect Ratio Preset
          </label>
          <select
            value={activePreset?.id || presetId}
            onChange={(e) => onPresetChange(e.target.value)}
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          >
            {channelPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.aspectRatio} · {p.dimensions})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            CTA Label
          </label>
          <input
            type="text"
            value={ctaLabel}
            onChange={(e) => onCtaChange(e.target.value)}
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block font-semibold text-[#141210] mb-1">
            Headline *
          </label>
          <input
            type="text"
            required
            value={headline}
            onChange={(e) => onHeadlineChange(e.target.value)}
            placeholder="Attention-grabbing headline..."
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block font-semibold text-[#141210] mb-1">
            Body Copy
          </label>
          <textarea
            rows={3}
            value={bodyCopy}
            onChange={(e) => onBodyCopyChange(e.target.value)}
            placeholder="Reusable caption or ad copy..."
            className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
          />
        </div>

        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            Save Template
          </button>
        </div>
      </div>

      {/* Live Aspect Ratio Preview Card */}
      <div className="rounded-2xl bg-white border border-orange-200 p-4 flex flex-col justify-between gap-3 text-xs">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#EA580C]">
            Live Frame Preview
          </span>
          <p className="font-semibold text-[#141210] mt-0.5">
            {activePreset?.label || "Aspect Preset"}
          </p>
          <p className="text-stone-500">
            {activePreset?.aspectRatio} · {activePreset?.dimensions}
          </p>
        </div>

        <div className="flex-1 flex items-center justify-center py-2">
          <div
            className={`w-full max-w-[180px] rounded-xl border-2 border-dashed border-orange-300 bg-[#FFF9F4] flex flex-col items-center justify-center p-3 text-center ${
              activePreset?.aspectRatio === "9:16"
                ? "aspect-[9/16]"
                : activePreset?.aspectRatio === "4:5"
                  ? "aspect-[4/5]"
                  : activePreset?.aspectRatio === "1.91:1"
                    ? "aspect-[191/100]"
                    : "aspect-square"
            }`}
          >
            <span className="font-semibold text-[#EA580C]">
              {activePreset?.aspectRatio || "1:1"}
            </span>
            <span className="text-[10px] text-stone-500 mt-1 line-clamp-2">
              {headline || "Your headline preview"}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-stone-500">
          {activePreset?.recommendedFor}
        </p>
      </div>
    </form>
  );
}

