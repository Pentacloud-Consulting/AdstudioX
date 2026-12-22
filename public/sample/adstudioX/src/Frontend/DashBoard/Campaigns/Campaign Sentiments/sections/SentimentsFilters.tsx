"use client";

import React from "react";
import type { SentimentsFilterState } from "../types/sentiments.types";

export interface FilterCampaignOption {
  id: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
}

interface SentimentsFiltersProps {
  filters: SentimentsFilterState;
  campaigns: FilterCampaignOption[];
  onChange: (next: SentimentsFilterState) => void;
}

export default function SentimentsFilters({
  filters,
  campaigns,
  onChange,
}: SentimentsFiltersProps) {
  const toggleCampaign = (id: string) => {
    const exists = filters.campaignIds.includes(id);
    if (exists) {
      onChange({
        ...filters,
        campaignIds: filters.campaignIds.filter((cid) => cid !== id),
      });
    } else if (filters.campaignIds.length < 10) {
      onChange({
        ...filters,
        campaignIds: [...filters.campaignIds, id],
      });
    }
  };

  return (
    <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <span className="block font-semibold text-[#141210] mb-1.5">
            Channel
          </span>
          <div className="inline-flex rounded-xl bg-white border border-orange-200 p-1 gap-1">
            {(["all", "facebook", "instagram", "linkedin"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => onChange({ ...filters, channel: ch })}
                className={`px-3 py-1 rounded-lg font-semibold capitalize cursor-pointer ${
                  filters.channel === ch
                    ? "bg-[#EA580C] text-white"
                    : "text-stone-600 hover:text-[#EA580C]"
                }`}
              >
                {ch === "all" ? "All Channels" : ch}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="sent-from"
            className="block font-semibold text-[#141210] mb-1.5"
          >
            From
          </label>
          <input
            id="sent-from"
            type="date"
            value={filters.from}
            onChange={(e) => onChange({ ...filters, from: e.target.value })}
            className="rounded-xl bg-white border border-orange-200 px-3 py-1.5 text-xs outline-none focus:border-[#EA580C]"
          />
        </div>

        <div>
          <label
            htmlFor="sent-to"
            className="block font-semibold text-[#141210] mb-1.5"
          >
            To
          </label>
          <input
            id="sent-to"
            type="date"
            value={filters.to}
            onChange={(e) => onChange({ ...filters, to: e.target.value })}
            className="rounded-xl bg-white border border-orange-200 px-3 py-1.5 text-xs outline-none focus:border-[#EA580C]"
          />
        </div>

        {(filters.from || filters.to || filters.campaignIds.length > 0) && (
          <button
            type="button"
            onClick={() =>
              onChange({
                channel: filters.channel,
                from: "",
                to: "",
                campaignIds: [],
              })
            }
            className="px-3 py-1.5 rounded-xl bg-white border border-orange-200 font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {campaigns.length > 0 && (
        <div>
          <span className="block font-semibold text-[#141210] mb-1.5">
            Filter Campaigns (up to 10 · {filters.campaignIds.length || "All"}{" "}
            selected)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {campaigns.map((c) => {
              const selected = filters.campaignIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCampaign(c.id)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${
                    selected
                      ? "bg-[#EA580C] text-white border-[#EA580C]"
                      : "bg-white text-stone-600 border-orange-200 hover:border-orange-300"
                  }`}
                >
                  {c.name} ({c.channel})
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

