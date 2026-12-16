"use client";

import React from "react";
import Link from "next/link";
import { Loader2, Send, Trash2 } from "lucide-react";

export interface TemplateViewItem {
  id: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
  presetId: string;
  aspectRatio: string;
  dimensions: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
}

interface TemplatesListProps {
  loading: boolean;
  templates: TemplateViewItem[];
  onDelete: (id: string) => void;
}

export default function TemplatesList({
  loading,
  templates,
  onDelete,
}: TemplatesListProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        Loading saved templates...
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
        No saved templates yet. Create one above to reuse across campaigns.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {templates.map((tpl) => (
        <article
          key={tpl.id}
          className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 flex items-start justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#141210]">
                {tpl.name}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-[10px] font-semibold capitalize text-[#EA580C]">
                {tpl.channel}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-medium text-stone-600">
                {tpl.aspectRatio} ({tpl.dimensions})
              </span>
            </div>
            <p className="text-xs font-medium text-[#141210]">{tpl.headline}</p>
            {tpl.bodyCopy && (
              <p className="text-xs text-stone-500 line-clamp-2">
                {tpl.bodyCopy}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/publisher?${new URLSearchParams({
                ...(tpl.channel === "facebook" || tpl.channel === "instagram"
                  ? { platform: tpl.channel }
                  : {}),
                ratio: tpl.aspectRatio,
                caption: [tpl.headline, tpl.bodyCopy, tpl.ctaLabel ? `CTA: ${tpl.ctaLabel}` : ""]
                  .filter(Boolean)
                  .join("\n\n"),
              }).toString()}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-[11px] font-semibold shadow-sm hover:opacity-95"
            >
              <Send className="w-3 h-3" />
              Use in Publisher
            </Link>

            <button
              type="button"
              onClick={() => onDelete(tpl.id)}
              aria-label="Delete template"
              className="p-2 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

