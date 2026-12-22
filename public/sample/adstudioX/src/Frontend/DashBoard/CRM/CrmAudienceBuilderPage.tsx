"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Database, Layers } from "lucide-react";
import type {
  CrmProvider,
  CrmPublicConnection,
  CrmReportImportRecord,
  CrmSyncSource,
} from "@/Backend/CRM/crm.types";
import CrmConnectorsCard from "./sections/CrmConnectorsCard";
import CrmImportedLeadsCard from "./sections/CrmImportedLeadsCard";
import CrmReportsBrowserCard from "./sections/CrmReportsBrowserCard";

interface CrmAudienceBuilderPageProps {
  onOpenLinkedInBuilder: () => void;
}

type AudienceBuilderTab = "connectors" | "imported_leads";

export default function CrmAudienceBuilderPage({
  onOpenLinkedInBuilder,
}: CrmAudienceBuilderPageProps): React.ReactElement {
  const [activeTab, setActiveTab] = useState<AudienceBuilderTab>("connectors");
  const [connections, setConnections] = useState<CrmPublicConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [importsVersion, setImportsVersion] = useState(0);
  const [totalImportedLeads, setTotalImportedLeads] = useState(0);
  const [selectedReportRef, setSelectedReportRef] = useState<{
    provider: CrmSyncSource;
    reportId: string;
  } | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/status", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        connections?: CrmPublicConnection[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to load CRM connectors.");
        return;
      }
      setError(null);
      setConnections(data.connections || []);
    } catch {
      setError("Network error loading CRM connectors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const crmConnected = params.get("crmConnected");
    const crmError = params.get("crmError");
    const subTab = params.get("crmTab");

    Promise.all([
      fetch("/api/crm/status", { cache: "no-store" }).then((res) =>
        res.json().then((data) => ({ ok: res.ok, data }))
      ),
      fetch("/api/crm/reports/leads", { cache: "no-store" })
        .then((res) => res.json())
        .catch(() => null),
    ])
      .then(([statusRes, leadsRes]) => {
        if (!active) return;
        const { ok, data } = statusRes as {
          ok: boolean;
          data: {
            ok?: boolean;
            connections?: CrmPublicConnection[];
            error?: string;
          };
        };
        if (subTab === "leads") {
          setActiveTab("imported_leads");
        }
        if (crmConnected) {
          setBannerNotice(
            `${
              crmConnected === "hubspot" ? "HubSpot" : "Zoho"
            } CRM connected. Select any report below to customize fields and save leads.`
          );
        }
        if (crmError) {
          setError(crmError);
        } else if (!ok || !data.ok) {
          setError(data.error || "Failed to load CRM connectors.");
        } else {
          setError(null);
        }
        setConnections(data.connections || []);

        const typedLeads = leadsRes as {
          ok?: boolean;
          importedReports?: CrmReportImportRecord[];
        } | null;
        if (typedLeads?.ok && Array.isArray(typedLeads.importedReports)) {
          const sum = typedLeads.importedReports.reduce(
            (acc, r) => acc + (r.importedCount || 0),
            0
          );
          setTotalImportedLeads(sum);
        }
      })
      .catch(() => {
        if (active) setError("Network error loading CRM connectors.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDisconnect = async (provider: CrmProvider) => {
    await fetch("/api/crm/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, clearCredentials: true }),
    });
    if (selectedReportRef?.provider === provider) {
      setSelectedReportRef(null);
    }
    setImportsVersion((v) => v + 1);
    await refreshStatus();
  };

  const handleReportImported = (imported: CrmReportImportRecord) => {
    setSelectedReportRef({
      provider: imported.provider,
      reportId: imported.reportId,
    });
    setImportsVersion((v) => v + 1);
    setTotalImportedLeads((prev) =>
      prev > 0 ? prev : imported.importedCount
    );
    fetch("/api/crm/reports/leads", { cache: "no-store" })
      .then((res) => res.json())
      .then(
        (data: {
          ok?: boolean;
          importedReports?: CrmReportImportRecord[];
        }) => {
          if (data?.ok && Array.isArray(data.importedReports)) {
            setTotalImportedLeads(
              data.importedReports.reduce(
                (acc, r) => acc + (r.importedCount || 0),
                0
              )
            );
          }
        }
      )
      .catch(() => {});
    setBannerNotice(
      `Saved ${imported.importedCount} leads from "${imported.reportName}" into Imported Leads.`
    );
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
            Growth &amp; Insights · Workspace Lead Repository
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Audience Builder &amp; CRM Sync
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Connect HubSpot or Zoho CRM, customize report columns before importing, and manage leads safely inside your workspace database.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLinkedInBuilder}
          className="px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 cursor-pointer self-start sm:self-center shrink-0"
        >
          Open LinkedIn CSV Builder
        </button>
      </div>

      {/* Audience Builder Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("connectors")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border cursor-pointer transition-colors ${
            activeTab === "connectors"
              ? "bg-[#141210] text-white border-[#141210]"
              : "bg-[#FAF8F5] text-stone-700 border-stone-200 hover:bg-stone-100"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>CRM Connections &amp; Reports</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("imported_leads")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border cursor-pointer transition-colors ${
            activeTab === "imported_leads"
              ? "bg-[#141210] text-white border-[#141210]"
              : "bg-[#FAF8F5] text-stone-700 border-stone-200 hover:bg-stone-100"
          }`}
        >
          <Database className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>Imported Leads</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              activeTab === "imported_leads"
                ? "bg-[#EA580C] text-white"
                : "bg-stone-200 text-[#141210]"
            }`}
          >
            {totalImportedLeads}
          </span>
        </button>
      </div>

      {bannerNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span>{bannerNotice}</span>
          <div className="flex items-center gap-2 shrink-0">
            {activeTab !== "imported_leads" && totalImportedLeads > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab("imported_leads")}
                className="rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Open Imported Leads →
              </button>
            )}
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              aria-label="Dismiss notification"
              className="rounded-md px-1.5 py-0.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {activeTab === "imported_leads" ? (
        <CrmImportedLeadsCard
          refreshSignal={importsVersion}
          selectedReportRef={selectedReportRef}
          onSelectReportRef={setSelectedReportRef}
          onTotalLeadsChanged={setTotalImportedLeads}
          onGoToConnectors={() => setActiveTab("connectors")}
        />
      ) : (
        <div className="space-y-5">
          <CrmConnectorsCard
            connections={connections}
            loading={loading}
            onRefresh={refreshStatus}
            onDisconnect={handleDisconnect}
          />

          <CrmReportsBrowserCard
            connections={connections}
            onImported={handleReportImported}
            onSelectExistingReport={(provider, reportId) => {
              setSelectedReportRef({ provider, reportId });
              setActiveTab("imported_leads");
            }}
          />
        </div>
      )}
    </section>
  );
}
