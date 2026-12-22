"use client";

import React from "react";
import type { PaidLeadsOverviewDto } from "../types/paidLeads.types";

export default function LeadsSummaryCards({
  totals,
}: {
  totals: PaidLeadsOverviewDto["totals"];
}) {
  const estCpl =
    totals.totalLeads > 0 && totals.totalPlannedBudget > 0
      ? (totals.totalPlannedBudget / totals.totalLeads).toFixed(2)
      : "—";

  const cards = [
    { label: "Total Paid Leads", value: String(totals.totalLeads) },
    { label: "New (Unread)", value: String(totals.newLeads) },
    { label: "Qualified Leads", value: String(totals.qualifiedLeads) },
    { label: "Active Lead Forms", value: String(totals.activeForms) },
    {
      label: "Planned Budget",
      value:
        totals.totalPlannedBudget > 0
          ? totals.totalPlannedBudget.toLocaleString()
          : "—",
    },
    { label: "Budget / Lead", value: estCpl },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-3.5"
        >
          <span className="text-[11px] text-stone-500 block truncate">
            {c.label}
          </span>
          <strong className="text-lg font-bold text-[#141210] mt-1 block tabular-nums">
            {c.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

