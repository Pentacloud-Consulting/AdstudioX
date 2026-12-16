"use client";

import React from "react";
import { Eye } from "lucide-react";
import type { PaidLeadDto, PaidLeadStatus } from "../types/paidLeads.types";

interface LeadsTableProps {
  leads: PaidLeadDto[];
  onSelectLead: (lead: PaidLeadDto) => void;
  onChangeStatus: (leadId: string, status: PaidLeadStatus) => void;
}

const STATUS_BADGE: Record<PaidLeadStatus, string> = {
  new: "bg-orange-50 text-[#EA580C] border-orange-200",
  contacted: "bg-blue-50 text-blue-700 border-blue-200",
  qualified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  archived: "bg-stone-100 text-stone-600 border-stone-200",
};

export default function LeadsTable({
  leads,
  onSelectLead,
  onChangeStatus,
}: LeadsTableProps) {
  if (leads.length === 0) {
    return (
      <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-[#141210]">
          No Paid Leads captured yet
        </p>
        <p className="text-xs text-stone-500 max-w-md mx-auto">
          Create a Lead Form in the &ldquo;Lead Forms &amp; Ad Links&rdquo; tab, share or attach it to your Paid Ad, or sync leads from your Facebook Page. Every submission appears here immediately.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-orange-100 text-[11px] text-stone-500">
              <th className="py-2 pr-3 font-semibold">Lead Name</th>
              <th className="py-2 pr-3 font-semibold">Email</th>
              <th className="py-2 pr-3 font-semibold">Phone</th>
              <th className="py-2 pr-3 font-semibold">Campaign / Form</th>
              <th className="py-2 pr-3 font-semibold">Source</th>
              <th className="py-2 pr-3 font-semibold">Status</th>
              <th className="py-2 pr-3 font-semibold">Captured</th>
              <th className="py-2 font-semibold text-right">Details</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr
                key={lead.id}
                onClick={() => onSelectLead(lead)}
                className="border-b border-orange-50 last:border-0 hover:bg-[#FFFBF7] cursor-pointer transition-colors"
              >
                <td className="py-3 pr-3 font-semibold text-[#141210]">
                  {lead.fullName}
                </td>
                <td className="py-3 pr-3 text-stone-600">
                  {lead.email || "—"}
                </td>
                <td className="py-3 pr-3 text-stone-600 tabular-nums">
                  {lead.phone || "—"}
                </td>
                <td className="py-3 pr-3 text-stone-600">
                  <span className="font-medium text-[#141210]">
                    {lead.campaignName || "Unassigned"}
                  </span>
                  {lead.formName ? ` · ${lead.formName}` : ""}
                </td>
                <td className="py-3 pr-3">
                  <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-semibold text-stone-600">
                    {lead.source === "meta_leadgen"
                      ? "Meta Instant Form"
                      : "adstudioX Form"}
                  </span>
                </td>
                <td
                  className="py-3 pr-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    aria-label={`Lead status for ${lead.fullName}`}
                    value={lead.status}
                    onChange={(e) =>
                      onChangeStatus(lead.id, e.target.value as PaidLeadStatus)
                    }
                    className={`px-2 py-1 rounded-full border text-[11px] font-semibold capitalize outline-none cursor-pointer ${STATUS_BADGE[lead.status]}`}
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="qualified">Qualified</option>
                    <option value="archived">Archived</option>
                  </select>
                </td>
                <td className="py-3 pr-3 text-stone-500 whitespace-nowrap">
                  {new Date(lead.createdAt).toLocaleString()}
                </td>
                <td className="py-3 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLead(lead);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

