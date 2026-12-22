"use client";

import React from "react";
import type { PaidAdBreakdownRow } from "../types/analysis.types";

interface PaidAdsTableProps {
  ads: PaidAdBreakdownRow[];
  currency: string;
  leadFormName?: string | null;
}

function money(v: number | null, currency: string): string {
  return v === null || !Number.isFinite(v)
    ? "—"
    : `${currency} ${v.toFixed(2)}`;
}

function count(v: number | null): string {
  return v === null || !Number.isFinite(v) ? "—" : v.toLocaleString();
}

export default function PaidAdsTable({
  ads,
  currency,
  leadFormName,
}: PaidAdsTableProps) {
  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#141210]">
          Ads &amp; Creative Performance ({ads.length})
        </h2>
        {leadFormName && (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
            Lead Form: {leadFormName}
          </span>
        )}
      </div>

      {ads.length === 0 ? (
        <p className="text-xs text-stone-500">
          No individual Ad delivery records found in this window yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-orange-100 text-[11px] text-stone-500">
                <th className="py-2 pr-3 font-semibold">Ad / Campaign</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Spend</th>
                <th className="py-2 pr-3 font-semibold">Impressions</th>
                <th className="py-2 pr-3 font-semibold">Clicks</th>
                <th className="py-2 pr-3 font-semibold">CTR</th>
                <th className="py-2 pr-3 font-semibold">CPC</th>
                <th className="py-2 pr-3 font-semibold">Leads</th>
                <th className="py-2 font-semibold">Cost / Lead</th>
              </tr>
            </thead>
            <tbody>
              {ads.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-orange-50 last:border-0"
                >
                  <td className="py-2.5 pr-3 font-medium text-[#141210] max-w-[240px] truncate">
                    {row.name}
                  </td>
                  <td className="py-2.5 pr-3 uppercase text-[10px] font-semibold text-[#EA580C]">
                    {row.effectiveStatus || row.status}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {money(row.spend, currency)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {count(row.impressions)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {count(row.clicks)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {row.ctr !== null ? `${row.ctr.toFixed(2)}%` : "—"}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {money(row.cpc, currency)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums font-semibold text-emerald-700">
                    {count(row.leads)}
                  </td>
                  <td className="py-2.5 tabular-nums">
                    {money(row.costPerLead, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

