"use client";

import React, { useEffect, useState } from "react";
import { Clock, Loader2, Sparkles } from "lucide-react";
import type { BestTimeSlot } from "@/Backend/Publisher/bestTime";

interface BestTimeSuggestionsProps {
  timezone: string;
  onApply: (localDate: string, localTime: string) => void;
}

export default function BestTimeSuggestions({
  timezone,
  onApply,
}: BestTimeSuggestionsProps): React.ReactElement {
  const [channel, setChannel] = useState<"all" | "facebook" | "instagram" | "linkedin">("all");
  const [slots, setSlots] = useState<BestTimeSlot[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(
      `/api/publisher/best-time?channel=${encodeURIComponent(
        channel
      )}&timezone=${encodeURIComponent(timezone || "UTC")}`,
      { cache: "no-store" }
    )
      .then((res) => res.json())
      .then((data: { ok?: boolean; suggestions?: BestTimeSlot[] }) => {
        if (!active) return;
        if (data.ok && Array.isArray(data.suggestions)) {
          setSlots(data.suggestions);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [channel, timezone]);

  return (
    <div className="rounded-xl border border-orange-200/80 bg-[#FFFBF7] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#141210]">
          <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>Best Time to Post</span>
        </div>
        <div className="inline-flex rounded-lg border border-orange-200 bg-white p-0.5 text-[10px] font-semibold">
          {(["all", "facebook", "instagram", "linkedin"] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={`px-2 py-0.5 rounded-md capitalize cursor-pointer ${
                channel === ch
                  ? "bg-[#EA580C] text-white"
                  : "text-stone-600 hover:text-[#EA580C]"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
          <span>Calculating optimal slots...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {slots.map((slot) => (
            <div
              key={slot.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-orange-100 bg-white px-2.5 py-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-[#141210]">
                  <Clock className="w-3 h-3 text-[#EA580C] shrink-0" />
                  <span>
                    {slot.dayLabel} · {slot.timeLabel}
                  </span>
                  <span className="rounded-full bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold text-[#EA580C]">
                    {slot.score}%
                  </span>
                </div>
                <p className="text-[10px] text-stone-500 truncate mt-0.5">
                  {slot.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onApply(slot.localDate, slot.localTime)}
                className="shrink-0 rounded-lg border border-orange-200 bg-[#FFF9F4] px-2.5 py-1 text-[10px] font-semibold text-[#EA580C] hover:bg-orange-100/70 cursor-pointer"
              >
                Apply
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

