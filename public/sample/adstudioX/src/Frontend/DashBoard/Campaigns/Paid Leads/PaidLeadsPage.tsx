"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import { EmptyState } from "../shared";
import { usePaidLeads } from "./hooks/usePaidLeads";
import LeadDetailModal from "./sections/LeadDetailModal";
import LeadFormsManager from "./sections/LeadFormsManager";
import LeadsSummaryCards from "./sections/LeadsSummaryCards";
import LeadsTable from "./sections/LeadsTable";
import {
  syncMetaLeadsApi,
  updateLeadStatusApi,
} from "./services/paidLeads.api";
import type {
  CampaignOptionDto,
  CreativeAssetOptionDto,
  PaidLeadDto,
  PaidLeadStatus,
} from "./types/paidLeads.types";

interface PaidLeadsPageProps {
  initialCampaignId?: string;
  fbPageIds?: Array<{ id: string; name: string }>;
  igAccountName?: string;
  onBack?: () => void;
}

export default function PaidLeadsPage({
  initialCampaignId = "",
  fbPageIds = [],
  igAccountName,
  onBack,
}: PaidLeadsPageProps) {
  const [tab, setTab] = useState<"leads" | "forms">("leads");
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [statusFilter, setStatusFilter] = useState<PaidLeadStatus | "all">(
    "all"
  );
  const [campaigns, setCampaigns] = useState<CampaignOptionDto[]>([]);
  const [assets, setAssets] = useState<CreativeAssetOptionDto[]>([]);
  const [selectedLead, setSelectedLead] = useState<PaidLeadDto | null>(null);
  const [syncingMeta, setSyncingMeta] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/campaigns", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/creative/assets", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([campJson, assetJson]) => {
        if (!active) return;
        if (Array.isArray(campJson?.campaigns)) {
          setCampaigns(campJson.campaigns);
        }
        if (Array.isArray(assetJson?.assets)) {
          setAssets(assetJson.assets);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const { data, loading, errorMsg, reload } = usePaidLeads(
    campaignId,
    statusFilter
  );

  const handleStatusChange = async (leadId: string, status: PaidLeadStatus) => {
    const res = await updateLeadStatusApi(leadId, status);
    if (res.ok) {
      if (selectedLead?.id === leadId) {
        setSelectedLead(res.lead);
      }
      await reload();
    }
  };

  const handleSyncMeta = async () => {
    const firstPage = fbPageIds[0];
    if (!firstPage) {
      setSyncMessage("Connect a Facebook Page under Social Integrations first.");
      return;
    }
    setSyncingMeta(true);
    setSyncMessage(null);
    const res = await syncMetaLeadsApi({
      pageId: firstPage.id,
      campaignId: campaignId || undefined,
    });
    if (res.ok) {
      setSyncMessage(
        `Checked ${res.formsChecked} Meta Lead Form(s) — imported ${res.syncedCount} new lead(s).`
      );
      await reload();
    } else {
      setSyncMessage(res.message);
    }
    setSyncingMeta(false);
  };

  const handleExportCsv = () => {
    if (!data || data.leads.length === 0) return;
    const headers = [
      "Name",
      "Email",
      "Phone",
      "Campaign",
      "Form",
      "Source",
      "Status",
      "Captured At",
    ];
    const rows = data.leads.map((l) => [
      l.fullName,
      l.email,
      l.phone,
      l.campaignName || "",
      l.formName || "",
      l.source,
      l.status,
      l.createdAt,
    ]);
    const csv = [headers, ...rows]
      .map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `adstudiox-paid-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div className="space-y-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to All Campaigns
            </button>
          )}
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Paid Leads &amp; Lead Forms
          </h1>
          <p className="text-sm text-stone-500">
            Create hosted Paid Lead Forms with Video/Image creatives, inspect captured leads inside adstudioX, and sync Meta Instant Forms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncingMeta}
            onClick={() => void handleSyncMeta()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#EA580C] ${
                syncingMeta ? "animate-spin" : ""
              }`}
            />
            <span>Sync Meta Leads</span>
          </button>

          <button
            type="button"
            disabled={!data || data.leads.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Export CSV</span>
          </button>
        </div>
      </header>

      {syncMessage && (
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-200 px-4 py-2.5 text-xs text-stone-700">
          {syncMessage}
        </div>
      )}

      {data && <LeadsSummaryCards totals={data.totals} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200 p-1 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("leads")}
            className={`px-4 py-1.5 rounded-lg font-semibold cursor-pointer ${
              tab === "leads"
                ? "bg-[#EA580C] text-white"
                : "text-stone-600 hover:text-[#EA580C]"
            }`}
          >
            Captured Leads ({data?.leads.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("forms")}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold cursor-pointer ${
              tab === "forms"
                ? "bg-[#EA580C] text-white"
                : "text-stone-600 hover:text-[#EA580C]"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Lead Forms &amp; Ad Links ({data?.forms.length ?? 0})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter leads by campaign"
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            className="rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 outline-none focus:border-[#EA580C]"
          >
            <option value="">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.channel})
              </option>
            ))}
          </select>

          {tab === "leads" && (
            <select
              aria-label="Filter leads by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as PaidLeadStatus | "all")
              }
              className="rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 outline-none focus:border-[#EA580C]"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="qualified">Qualified</option>
              <option value="archived">Archived</option>
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-44 rounded-2xl bg-[#FFFBF7] border border-orange-100 animate-pulse" />
      ) : errorMsg ? (
        <EmptyState
          title="Could not load Paid Leads"
          description={errorMsg}
          actionLabel="Retry"
          onAction={() => void reload()}
        />
      ) : !data ? null : tab === "leads" ? (
        <LeadsTable
          leads={data.leads}
          onSelectLead={setSelectedLead}
          onChangeStatus={(id, st) => void handleStatusChange(id, st)}
        />
      ) : (
        <LeadFormsManager
          forms={data.forms}
          campaigns={campaigns}
          assets={assets}
          defaultCampaignId={campaignId}
          fbPageName={fbPageIds[0]?.name}
          igHandle={igAccountName}
          onChanged={reload}
        />
      )}

      {selectedLead && (
        <LeadDetailModal
          lead={selectedLead}
          onClose={() => setSelectedLead(null)}
          onChangeStatus={(id, st) => void handleStatusChange(id, st)}
        />
      )}
    </section>
  );
}

