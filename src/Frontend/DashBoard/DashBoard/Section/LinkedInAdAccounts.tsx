"use client";

import React, { useState } from "react";
import { BarChart3, Building2, Users } from "lucide-react";
import LinkedInAudienceBuilder from "@/Frontend/DashBoard/DashBoard/Linkedin/LinkedInAudienceBuilder";
import type { LinkedInAdAccountSummary } from "./types";
import { GUARDED_COMPANY_AD_ACCOUNT_NAME } from "./utils";

interface LinkedInAdAccountsProps {
  accounts: LinkedInAdAccountSummary[];
  loading: boolean;
  error?: string | null;
  onSelectAccountForReport?: (accountId: string) => void;
  onOpenIntegration: () => void;
}

export default function LinkedInAdAccounts({
  accounts,
  loading,
  error = null,
  onSelectAccountForReport,
  onOpenIntegration,
}: LinkedInAdAccountsProps) {
  const [audienceAccountId, setAudienceAccountId] = useState<string | null>(
    null
  );

  if (error) {
    return (
      <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
        {error}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-orange-100 p-5 h-32 animate-pulse" />
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-orange-200/70 p-5 text-xs text-stone-500 flex flex-wrap items-center justify-between gap-3">
        <span>No LinkedIn ad accounts discovered yet.</span>
        <button
          type="button"
          onClick={onOpenIntegration}
          className="px-3.5 py-1.5 rounded-xl bg-[#FFF9F4] border border-orange-200 text-[#EA580C] font-semibold cursor-pointer"
        >
          Connect LinkedIn
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#0A66C2]" />
          <h2 className="text-base font-semibold text-[#141210]">
            LinkedIn Ad Accounts
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenIntegration}
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Open Full LinkedIn Hub →
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {accounts.map((acc) => (
          <div
            key={acc.accountId}
            className="rounded-xl border border-orange-100 bg-[#FFFBF7] p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#141210] truncate">
                {acc.name}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                ID: {acc.accountId} · {acc.currency} · {acc.status}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onSelectAccountForReport && (
                <button
                  type="button"
                  onClick={() => onSelectAccountForReport(acc.accountId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
                >
                  <BarChart3 className="w-3 h-3 text-[#EA580C]" />
                  View report
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setAudienceAccountId((prev) =>
                    prev === acc.accountId ? null : acc.accountId
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFF4EA] border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                <Users className="w-3 h-3" />
                Build audience
              </button>
            </div>
          </div>
        ))}
      </div>

      {audienceAccountId && (
        <div className="pt-2 border-t border-orange-100">
          <LinkedInAudienceBuilder
            account={
              accounts.find((a) => a.accountId === audienceAccountId) ?? {
                accountId: audienceAccountId,
                name: audienceAccountId,
                status: "ACTIVE",
                currency: "USD",
              }
            }
            guardedCompanyAccountName={GUARDED_COMPANY_AD_ACCOUNT_NAME}
            onClose={() => setAudienceAccountId(null)}
          />
        </div>
      )}
    </div>
  );
}
