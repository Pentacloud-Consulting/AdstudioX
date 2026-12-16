"use client";

import React from "react";
import { LayoutTemplate } from "lucide-react";

export default function TemplatesHeader() {
  return (
    <header className="pb-5 border-b border-orange-100">
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
        <LayoutTemplate className="w-3 h-3" />
        Creative Studio · Aspect Ratio Builder
      </span>
      <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
        Templates Builder
      </h1>
      <p className="text-sm text-stone-500 mt-1">
        Build reusable post &amp; ad templates using channel-specific aspect ratio presets for Facebook, Instagram, and LinkedIn.
      </p>
    </header>
  );
}

