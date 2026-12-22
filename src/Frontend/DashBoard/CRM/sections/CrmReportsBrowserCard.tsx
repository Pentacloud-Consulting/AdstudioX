"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import type {
  CrmFieldDefinition,
  CrmImportHistoryRecord,
  CrmProvider,
  CrmPublicConnection,
  CrmReportDescriptor,
  CrmReportImportRecord,
} from "@/Backend/CRM/crm.types";
import CrmColumnCustomizerModal from "./CrmColumnCustomizerModal";

interface CrmReportsBrowserCardProps {
  connections: CrmPublicConnection[];
  onImported: (report: CrmReportImportRecord) => void;
  onSelectExistingReport: (
    provider: CrmProvider,
    reportId: string
  ) => void;
}

type ReportFilterTab = "all" | "owner_rep" | "views";

interface PendingPreviewState {
  provider: CrmProvider;
  report: CrmReportDescriptor;
  totalCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
  availableFields: CrmFieldDefinition[];
  suggestedColumns: string[];
}

const REPORTS_PER_PAGE = 8;

export default function CrmReportsBrowserCard({
  connections,
  onImported,
  onSelectExistingReport,
}: CrmReportsBrowserCardProps): React.ReactElement {
  const connectedConnections = connections.filter(
    (c) => c.status === "connected"
  );
  const connectedProviders = connectedConnections.map((c) => c.provider);

  const [selectedProvider, setSelectedProvider] = useState<CrmProvider | "">(
    connectedProviders[0] ?? ""
  );
  const [filterTab, setFilterTab] = useState<ReportFilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [hideEmpty, setHideEmpty] = useState(false);
  const [page, setPage] = useState(1);
  const [reports, setReports] = useState<CrmReportDescriptor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [savingImport, setSavingImport] = useState(false);
  const [pendingPreview, setPendingPreview] =
    useState<PendingPreviewState | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const activeProvider: CrmProvider | "" =
    selectedProvider && connectedProviders.includes(selectedProvider)
      ? selectedProvider
      : connectedProviders[0] ?? "";

  useEffect(() => {
    if (!activeProvider) return;
    let active = true;
    fetch(`/api/crm/reports?provider=${encodeURIComponent(activeProvider)}`, {
      cache: "no-store",
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            reports?: CrmReportDescriptor[];
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok) {
            setReports([]);
            setError(data.error || "Unable to fetch CRM reports.");
            return;
          }
          setError(null);
          setReports(data.reports || []);
        }
      )
      .catch(() => {
        if (active) {
          setReports([]);
          setError("Network error while loading CRM reports.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeProvider]);

  const handleRefresh = async () => {
    if (!activeProvider) return;
    setLoading(true);
    setError(null);
    setImportNotice(null);
    try {
      const res = await fetch(
        `/api/crm/reports?provider=${encodeURIComponent(activeProvider)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        reports?: CrmReportDescriptor[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to fetch CRM reports.");
        return;
      }
      setReports(data.reports || []);
    } catch {
      setError("Network error while refreshing CRM reports.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartPreview = async (report: CrmReportDescriptor) => {
    if (!activeProvider) return;
    setPreviewingId(report.reportId);
    setError(null);
    setImportNotice(null);
    try {
      const res = await fetch("/api/crm/reports/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeProvider,
          reportId: report.reportId,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        totalCount?: number;
        duplicateCount?: number;
        skippedInvalidCount?: number;
        availableFields?: CrmFieldDefinition[];
        suggestedColumns?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.availableFields) {
        setError(data.error || "Failed to fetch report fields preview.");
        return;
      }

      setPendingPreview({
        provider: activeProvider,
        report,
        totalCount: data.totalCount ?? 0,
        duplicateCount: data.duplicateCount ?? 0,
        skippedInvalidCount: data.skippedInvalidCount ?? 0,
        availableFields: data.availableFields,
        suggestedColumns: data.suggestedColumns || [],
      });
    } catch {
      setError("Network error while fetching CRM report fields.");
    } finally {
      setPreviewingId(null);
    }
  };

  const handleConfirmSaveAndSync = async (orderedColumns: string[]) => {
    if (!pendingPreview) return;
    setSavingImport(true);
    setError(null);
    try {
      const res = await fetch("/api/crm/reports/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: pendingPreview.provider,
          reportId: pendingPreview.report.reportId,
          reportName: pendingPreview.report.reportName,
          reportType: pendingPreview.report.reportType,
          selectedColumns: orderedColumns,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: CrmReportImportRecord;
        historyEntry?: CrmImportHistoryRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        setError(data.error || "Failed to save and sync leads to AdStudioX.");
        return;
      }

      const savedReport = data.report;
      setReports((prev) =>
        prev.map((item) =>
          item.reportId === savedReport.reportId
            ? {
                ...item,
                importedCount: savedReport.importedCount,
                lastImportedAt: savedReport.lastSyncedAt,
              }
            : item
        )
      );
      setImportNotice(
        `Saved ${savedReport.importedCount} leads from "${savedReport.reportName}" with ${savedReport.selectedColumns.length} customized columns.`
      );
      setPendingPreview(null);
      onImported(savedReport);
    } catch {
      setError("Network error while saving CRM report leads.");
    } finally {
      setSavingImport(false);
    }
  };

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterTab === "owner_rep" && r.reportType !== "owner_rep") {
        return false;
      }
      if (
        filterTab === "views" &&
        r.reportType !== "list" &&
        r.reportType !== "custom_view" &&
        r.reportType !== "all"
      ) {
        return false;
      }
      if (hideEmpty && r.leadCount === 0) {
        return false;
      }
      if (
        q &&
        !r.reportName.toLowerCase().includes(q) &&
        !(r.subtitle && r.subtitle.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [reports, filterTab, hideEmpty, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredReports.length / REPORTS_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);
  const visibleReports = filteredReports.slice(
    (safePage - 1) * REPORTS_PER_PAGE,
    safePage * REPORTS_PER_PAGE
  );

  if (connectedProviders.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-orange-200 bg-[#FFFBF7] p-6 text-center space-y-1.5">
        <p className="text-sm font-semibold text-[#141210]">
          Available CRM Reports · Selective Import
        </p>
        <p className="text-xs text-stone-500 max-w-xl mx-auto">
          Connect HubSpot CRM or Zoho CRM above to browse your Sales Rep reports, Lists, and Custom Views with live counts — customize fields first, then Save &amp; Sync into your workspace database.
        </p>
      </div>
    );
  }

  const typeLabel = (type: CrmReportDescriptor["reportType"]) => {
    if (type === "owner_rep") return "Sales Rep";
    if (type === "list") return "List";
    if (type === "custom_view") return "Custom View";
    if (type === "all") return "Full Module";
    return "Report";
  };

  return (
    <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4">
      {/* Header + Segmented Connected CRM Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#141210]">
            Available CRM Reports · Selective Import
          </h3>
          <p className="text-xs text-stone-500">
            Select a report below to customize &amp; order its fields before saving leads into your database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-orange-200 bg-white p-1 gap-1">
            {connectedConnections.map((conn) => {
              const isSelected = activeProvider === conn.provider;
              return (
                <button
                  key={conn.provider}
                  type="button"
                  onClick={() => {
                    if (activeProvider !== conn.provider) {
                      setLoading(true);
                      setPage(1);
                      setSelectedProvider(conn.provider);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[#141210] text-white"
                      : "text-stone-600 hover:bg-orange-50"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelected ? "bg-emerald-400" : "bg-emerald-500"
                    }`}
                  />
                  <span>
                    {conn.provider === "hubspot" ? "HubSpot CRM" : "Zoho CRM"}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRefresh()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters + Search + Hide Empty */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
          </span>
          {(
            [
              { id: "all", label: `All (${reports.length})` },
              {
                id: "owner_rep",
                label: `By Sales Rep (${
                  reports.filter((r) => r.reportType === "owner_rep").length
                })`,
              },
              {
                id: "views",
                label: `Lists & Views (${
                  reports.filter((r) => r.reportType !== "owner_rep").length
                })`,
              },
            ] as Array<{ id: ReportFilterTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterTab(tab.id);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                filterTab === tab.id
                  ? "bg-[#FFF9F4] border-[#EA580C] text-[#EA580C]"
                  : "bg-white border-orange-200 text-stone-600 hover:bg-orange-50/50"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setHideEmpty((prev) => !prev);
              setPage(1);
            }}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
              hideEmpty
                ? "bg-[#141210] border-[#141210] text-white"
                : "bg-white border-orange-200 text-stone-600 hover:bg-orange-50/50"
            }`}
          >
            Hide 0-lead views
          </button>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search reports, reps, or views..."
            className="w-full rounded-xl border border-orange-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-300"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {importNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{importNotice}</span>
        </div>
      )}

      {loading && reports.length === 0 ? (
        <div className="flex items-center gap-2 py-8 justify-center text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          <span>Fetching CRM reports and lead counts...</span>
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="rounded-xl border border-orange-200/70 bg-white px-4 py-8 text-center text-xs text-stone-500">
          No CRM reports matched your current filter.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-orange-200/80 bg-white overflow-x-auto">
            <table className="min-w-full divide-y divide-orange-100 text-xs">
              <thead className="bg-[#FFF9F4]">
                <tr>
                  <th className="px-4 py-2.5 text-left font-bold text-[#141210]">
                    Report / Sales Rep / View
                  </th>
                  <th className="px-4 py-2.5 text-left font-bold text-[#141210]">
                    Type
                  </th>
                  <th className="px-4 py-2.5 text-right font-bold text-[#141210]">
                    CRM Leads
                  </th>
                  <th className="px-4 py-2.5 text-left font-bold text-[#141210]">
                    Database Status
                  </th>
                  <th className="px-4 py-2.5 text-right font-bold text-[#141210]">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100/70">
                {visibleReports.map((report) => {
                  const isBusy = previewingId === report.reportId;
                  const hasImported = (report.importedCount ?? 0) > 0;
                  return (
                    <tr
                      key={`${report.provider}-${report.reportId}`}
                      className="hover:bg-orange-50/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#141210]">
                          {report.reportName}
                        </p>
                        {report.subtitle && (
                          <p className="text-[11px] text-stone-500">
                            {report.subtitle}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 border border-orange-200/70 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C]">
                          {report.reportType === "owner_rep" ? (
                            <Users className="w-3 h-3" />
                          ) : (
                            <FileSpreadsheet className="w-3 h-3" />
                          )}
                          {typeLabel(report.reportType)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-mono font-semibold text-[#141210]">
                        {report.leadCount !== null
                          ? report.leadCount.toLocaleString()
                          : "Live"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {hasImported ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            Stored ({report.importedCount?.toLocaleString()})
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400">
                            Not imported
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {hasImported && activeProvider && (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectExistingReport(
                                  activeProvider,
                                  report.reportId
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-orange-50 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#EA580C]" />
                              <span>View</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={Boolean(previewingId) || savingImport}
                            onClick={() => void handleStartPreview(report)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                              hasImported
                                ? "border border-orange-200 bg-[#FFF9F4] text-[#EA580C] hover:bg-orange-100/70"
                                : "bg-[#141210] text-white hover:bg-[#EA580C]"
                            }`}
                          >
                            {isBusy ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Loading Fields...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>
                                  {hasImported ? "Re-Sync" : "Import Leads"}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-stone-600 px-1">
              <span>
                Showing {(safePage - 1) * REPORTS_PER_PAGE + 1}–
                {Math.min(safePage * REPORTS_PER_PAGE, filteredReports.length)} of{" "}
                {filteredReports.length} reports
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 hover:bg-orange-50 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="text-[11px] font-semibold">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 hover:bg-orange-50 cursor-pointer disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {pendingPreview && (
        <CrmColumnCustomizerModal
          key={`preview-${pendingPreview.provider}-${pendingPreview.report.reportId}`}
          open={Boolean(pendingPreview)}
          reportName={pendingPreview.report.reportName}
          availableFields={pendingPreview.availableFields}
          selectedColumns={pendingPreview.suggestedColumns}
          saving={savingImport}
          title="Customize Fields Before Saving to AdStudioX"
          infoBanner={`Previewed ${pendingPreview.totalCount.toLocaleString()} valid leads (${pendingPreview.availableFields.length} CRM fields discovered${
            pendingPreview.duplicateCount > 0
              ? `, ${pendingPreview.duplicateCount} duplicates removed`
              : ""
          }). Nothing has been saved to the database yet — add, remove, or reorder columns below, then click "Save & Sync to ADX".`}
          confirmLabel="Save & Sync to ADX"
          onClose={() => {
            if (!savingImport) setPendingPreview(null);
          }}
          onSave={handleConfirmSaveAndSync}
        />
      )}
    </div>
  );
}
