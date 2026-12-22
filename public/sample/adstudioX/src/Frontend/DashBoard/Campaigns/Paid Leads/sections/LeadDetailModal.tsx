"use client";

import React from "react";
import { Mail, Phone, User, X } from "lucide-react";
import type { PaidLeadDto, PaidLeadStatus } from "../types/paidLeads.types";

interface LeadDetailModalProps {
  lead: PaidLeadDto;
  onClose: () => void;
  onChangeStatus: (leadId: string, status: PaidLeadStatus) => void;
}

export default function LeadDetailModal({
  lead,
  onClose,
  onChangeStatus,
}: LeadDetailModalProps) {
  const extraEntries = Object.entries(lead.answers ?? {}).filter(
    ([k]) => k !== "full_name" && k !== "email" && k !== "phone" && k !== "phone_number"
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-[24px] bg-white border border-orange-200 shadow-2xl p-6 space-y-5 text-xs">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-orange-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#FFF9F4] border border-orange-200 text-[#EA580C] flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="lead-detail-title"
                className="text-base font-semibold text-[#141210]"
              >
                {lead.fullName}
              </h2>
              <p className="text-stone-500">
                {lead.campaignName || "Paid Lead"} ·{" "}
                {new Date(lead.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead details"
            className="p-2 rounded-xl text-stone-500 hover:text-[#EA580C] hover:bg-orange-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-stone-600">
              <Mail className="w-3.5 h-3.5 text-[#EA580C]" />
              Email
            </span>
            <strong className="text-[#141210]">{lead.email || "—"}</strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-stone-600">
              <Phone className="w-3.5 h-3.5 text-[#EA580C]" />
              Phone / WhatsApp
            </span>
            <strong className="text-[#141210] tabular-nums">
              {lead.phone || "—"}
            </strong>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 flex items-center justify-between">
            <span className="text-stone-600">Lead Status</span>
            <select
              value={lead.status}
              onChange={(e) =>
                onChangeStatus(lead.id, e.target.value as PaidLeadStatus)
              }
              className="rounded-lg bg-white border border-orange-200 px-2.5 py-1 font-semibold capitalize text-[#141210] outline-none"
            >
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="qualified">Qualified</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {extraEntries.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-semibold text-[#141210]">Form Responses</h3>
            <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 space-y-2">
              {extraEntries.map(([key, val]) => (
                <div key={key} className="flex justify-between gap-3">
                  <span className="text-stone-500 capitalize">
                    {key.replace(/_/g, " ")}
                  </span>
                  <span className="font-medium text-[#141210] text-right">
                    {val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

