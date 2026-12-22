"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import type { SentimentByCampaignRow } from "../types/sentiments.types";

interface SentimentByCampaignProps {
  rows: SentimentByCampaignRow[];
  onSelectCampaign: (campaignId: string) => void;
}

export default function SentimentByCampaign({
  rows,
  onSelectCampaign,
}: SentimentByCampaignProps) {
  if (rows.length === 0) return null;

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-[#141210]">
        Sentiment by Campaign (Click any row to open Analysis)
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-orange-100 text-[11px] text-stone-500">
              <th className="py-2 pr-3 font-semibold">Campaign</th>
              <th className="py-2 pr-3 font-semibold">Channel</th>
              <th className="py-2 pr-3 font-semibold">Positive</th>
              <th className="py-2 pr-3 font-semibold">Neutral</th>
              <th className="py-2 pr-3 font-semibold">Negative</th>
              <th className="py-2 pr-3 font-semibold">Distribution</th>
              <th className="py-2 font-semibold"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const posPct =
                row.total > 0 ? Math.round((row.positive / row.total) * 100) : 0;
              const neuPct =
                row.total > 0 ? Math.round((row.neutral / row.total) * 100) : 0;
              const negPct = Math.max(0, 100 - posPct - neuPct);

              return (
                <tr
                  key={row.campaignId}
                  onClick={() => onSelectCampaign(row.campaignId)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectCampaign(row.campaignId);
                    }
                  }}
                  className="border-b border-orange-50 last:border-0 hover:bg-[#FFFBF7] cursor-pointer transition-colors"
                >
                  <td className="py-3 pr-3 font-semibold text-[#141210]">
                    {row.name}
                  </td>
                  <td className="py-3 pr-3 capitalize text-stone-600">
                    {row.channel}
                  </td>
                  <td className="py-3 pr-3 tabular-nums text-emerald-700 font-medium">
                    {row.positive}
                  </td>
                  <td className="py-3 pr-3 tabular-nums text-stone-600">
                    {row.neutral}
                  </td>
                  <td className="py-3 pr-3 tabular-nums text-rose-700 font-medium">
                    {row.negative}
                  </td>
                  <td className="py-3 pr-3 min-w-[120px]">
                    {row.total === 0 ? (
                      <span className="text-stone-400">No comments</span>
                    ) : (
                      <div className="w-28 h-2 rounded-full overflow-hidden flex bg-stone-100">
                        <span
                          style={{ width: `${posPct}%` }}
                          className="bg-emerald-500"
                        />
                        <span
                          style={{ width: `${neuPct}%` }}
                          className="bg-stone-400"
                        />
                        <span
                          style={{ width: `${negPct}%` }}
                          className="bg-rose-500"
                        />
                      </div>
                    )}
                  </td>
                  <td className="py-3 text-right text-[#EA580C]">
                    <ArrowRight className="w-3.5 h-3.5 inline" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

