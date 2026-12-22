"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CrmImportedLeadRecord,
  CrmImportHistoryRecord,
  CrmReportImportRecord,
  CrmSyncSource,
} from "@/Backend/CRM/crm.types";
import CrmColumnCustomizerModal from "./CrmColumnCustomizerModal";

interface CrmImportedLeadsCardProps {
  refreshSignal: number;
  selectedReportRef: { provider: CrmSyncSource; reportId: string } | null;
  onSelectReportRef: (
    ref: { provider: CrmSyncSource; reportId: string } | null
  ) => void;
  onTotalLeadsChanged?: (totalLeads: number) => void;
  onGoToConnectors?: () => void;
}

type InnerView = "table" | "history";

function formatCompactDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CrmImportedLeadsCard({
  refreshSignal,
  selectedReportRef,
  onSelectReportRef,
  onTotalLeadsChanged,
  onGoToConnectors,
}: CrmImportedLeadsCardProps): React.ReactElement {
  const [importedReports, setImportedReports] = useState<
    CrmReportImportRecord[]
  >([]);
  const [importHistory, setImportHistory] = useState<CrmImportHistoryRecord[]>(
    []
  );
  const [innerView, setInnerView] = useState<InnerView>("table");
  const [report, setReport] = useState<CrmReportImportRecord | null>(null);
  const [leads, setLeads] = useState<CrmImportedLeadRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [savingCols, setSavingCols] = useState(false);
  const [resyncing, setResyncing] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [inspectedLead, setInspectedLead] =
    useState<CrmImportedLeadRecord | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalStoredCount = useMemo(
    () => importedReports.reduce((sum, r) => sum + (r.importedCount || 0), 0),
    [importedReports]
  );

  const activeTarget = useMemo(() => {
    if (selectedReportRef?.reportId === "ALL" && importedReports.length > 0) {
      return selectedReportRef;
    }
    if (
      selectedReportRef &&
      importedReports.some(
        (r) =>
          r.provider === selectedReportRef.provider &&
          r.reportId === selectedReportRef.reportId
      )
    ) {
      return selectedReportRef;
    }
    const first = importedReports[0];
    return first
      ? { provider: first.provider, reportId: first.reportId }
      : null;
  }, [importedReports, selectedReportRef]);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/reports/leads", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            importedReports?: CrmReportImportRecord[];
            importHistory?: CrmImportHistoryRecord[];
          };
        }) => {
          if (!active) return;
          if (ok && data.ok) {
            const list = data.importedReports || [];
            setImportedReports(list);
            setImportHistory(data.importHistory || []);
            const count = list.reduce(
              (sum, r) => sum + (r.importedCount || 0),
              0
            );
            onTotalLeadsChanged?.(count);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingReports(false);
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, localRefresh, onTotalLeadsChanged]);

  const loadReportDetails = useCallback(
    async (
      provider: CrmSyncSource,
      reportId: string,
      targetPage: number,
      targetSearch: string
    ) => {
      setLoadingLeads(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          reportId,
          page: String(targetPage),
          pageSize: String(pageSize),
        });
        if (reportId !== "ALL") {
          params.set("provider", provider);
        }
        if (targetSearch.trim()) {
          params.set("search", targetSearch.trim());
        }
        const res = await fetch(`/api/crm/reports/leads?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          report?: CrmReportImportRecord;
          leads?: CrmImportedLeadRecord[];
          total?: number;
          page?: number;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.report) {
          setError(data.error || "Unable to load imported leads.");
          return;
        }
        setReport(data.report);
        setLeads(data.leads || []);
        setTotal(data.total ?? 0);
        setPage(data.page ?? targetPage);
      } catch {
        setError("Network error while loading imported leads.");
      } finally {
        setLoadingLeads(false);
      }
    },
    [pageSize]
  );

  useEffect(() => {
    if (!activeTarget) return;
    let active = true;
    const params = new URLSearchParams({
      reportId: activeTarget.reportId,
      page: String(page),
      pageSize: String(pageSize),
    });
    if (activeTarget.reportId !== "ALL") {
      params.set("provider", activeTarget.provider);
    }
    if (appliedSearch.trim()) {
      params.set("search", appliedSearch.trim());
    }
    fetch(`/api/crm/reports/leads?${params.toString()}`, { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            report?: CrmReportImportRecord;
            leads?: CrmImportedLeadRecord[];
            total?: number;
            page?: number;
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok || !data.report) {
            setError(data.error || "Failed to load leads table.");
            return;
          }
          setError(null);
          setReport(data.report);
          setLeads(data.leads || []);
          setTotal(data.total ?? 0);
        }
      )
      .catch(() => {
        if (active) setError("Network error while fetching imported leads.");
      })
      .finally(() => {
        if (active) setLoadingLeads(false);
      });
    return () => {
      active = false;
    };
  }, [activeTarget, page, pageSize, appliedSearch, refreshSignal, localRefresh]);

  const fieldLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of report?.availableFields ?? []) {
      map.set(f.key, f.label || f.key);
    }
    return map;
  }, [report]);

  const handleSaveColumns = async (orderedColumns: string[]) => {
    if (!report || report.reportId === "ALL") return;
    setSavingCols(true);
    setError(null);
    try {
      const res = await fetch("/api/crm/reports/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: report.provider,
          reportId: report.reportId,
          selectedColumns: orderedColumns,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: CrmReportImportRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        setError(data.error || "Failed to save column selection.");
        return;
      }
      setReport(data.report);
      setImportedReports((prev) =>
        prev.map((r) =>
          r.provider === data.report!.provider &&
          r.reportId === data.report!.reportId
            ? data.report!
            : r
        )
      );
      setCustomizerOpen(false);
    } catch {
      setError("Network error while updating columns.");
    } finally {
      setSavingCols(false);
    }
  };

  const handleResync = async () => {
    if (
      !report ||
      report.reportId === "ALL" ||
      report.provider === "zapier" ||
      report.provider === "csv"
    ) {
      return;
    }
    setResyncing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/crm/reports/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: report.provider,
          reportId: report.reportId,
          reportName: report.reportName,
          reportType: report.reportType,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: CrmReportImportRecord;
        historyEntry?: CrmImportHistoryRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        setError(data.error || "Failed to re-sync report.");
        return;
      }
      if (data.historyEntry) {
        setNotice(
          `Re-synced "${data.report.reportName}": ${data.historyEntry.insertedCount} new, ${data.historyEntry.updatedCount} updated, ${data.historyEntry.duplicateCount} duplicates skipped.`
        );
      }
      setLocalRefresh((v) => v + 1);
      await loadReportDetails(
        data.report.provider,
        data.report.reportId,
        1,
        appliedSearch
      );
    } catch {
      setError("Network error during report re-sync.");
    } finally {
      setResyncing(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCsv(true);
    setError(null);
    setNotice(null);
    try {
      const csvText = await file.text();
      const res = await fetch("/api/crm/reports/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceKind: "csv_file",
          filename: file.name,
          csvText,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: CrmReportImportRecord;
        historyEntry?: CrmImportHistoryRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.report) {
        setError(data.error || "CSV import failed.");
        return;
      }
      setNotice(
        `Imported "${file.name}" into workspace DB (${
          data.historyEntry?.insertedCount ?? data.report.importedCount
        } new, ${data.historyEntry?.duplicateCount ?? 0} duplicates skipped).`
      );
      setLocalRefresh((v) => v + 1);
      onSelectReportRef({
        provider: data.report.provider,
        reportId: data.report.reportId,
      });
      setInnerView("table");
    } catch {
      setError("Failed to read or import CSV file.");
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!report || report.reportId === "ALL") return;
    const res = await fetch("/api/crm/reports/leads", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: report.provider,
        reportId: report.reportId,
      }),
    });
    if (res.ok) {
      const remaining = importedReports.filter(
        (r) =>
          !(r.provider === report.provider && r.reportId === report.reportId)
      );
      setImportedReports(remaining);
      setReport(null);
      setLeads([]);
      setTotal(0);
      onTotalLeadsChanged?.(
        remaining.reduce((sum, r) => sum + (r.importedCount || 0), 0)
      );
      onSelectReportRef(
        remaining[0]
          ? { provider: remaining[0].provider, reportId: remaining[0].reportId }
          : null
      );
    }
  };

  const handleCopyLeadId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const isAllView = report?.reportId === "ALL";
  const exportUrl = report
    ? isAllView
      ? "/api/crm/reports/export?reportId=ALL"
      : `/api/crm/reports/export?provider=${encodeURIComponent(
          report.provider
        )}&reportId=${encodeURIComponent(report.reportId)}`
    : "#";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-stone-200/90 bg-white p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(20,18,16,0.12)] space-y-5">
        {/* Clean Header + Mode Switcher + Single-Row Utilities */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-stone-100">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#141210]">
                Imported Leads Database
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                <Database className="w-3 h-3" />
                DB Storage Only
              </span>
            </div>
            <p className="text-xs text-stone-500">
              Validated, deduplicated workspace lead records with source report &amp; import timestamp traceability.
            </p>
          </div>

          {/* Primary View Toggle + CSV Upload */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 bg-[#FAF8F5] p-1 gap-1">
              <button
                type="button"
                onClick={() => setInnerView("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  innerView === "table"
                    ? "bg-white text-[#141210] shadow-xs border border-stone-200/80"
                    : "text-stone-600 hover:text-[#141210]"
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Leads Table</span>
              </button>
              <button
                type="button"
                onClick={() => setInnerView("history")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  innerView === "history"
                    ? "bg-white text-[#141210] shadow-xs border border-stone-200/80"
                    : "text-stone-600 hover:text-[#141210]"
                }`}
              >
                <History className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Import History ({importHistory.length})</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleCsvUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingCsv}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-[#141210] hover:bg-stone-50 cursor-pointer disabled:opacity-50"
            >
              {uploadingCsv ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#EA580C]" />
              )}
              <span>Import CSV</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-600 hover:text-red-800 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loadingReports ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            <span>Loading imported leads repository...</span>
          </div>
        ) : importedReports.length === 0 && innerView === "table" ? (
          <div className="rounded-2xl border border-dashed border-stone-200 bg-[#FAF8F5] p-10 text-center space-y-3">
            <FileSpreadsheet className="w-9 h-9 text-[#EA580C] mx-auto opacity-85" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#141210]">
                No Leads Stored Yet
              </p>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                Select a CRM report from Connections &amp; Reports or upload a CSV file to store leads safely with complete field details and source history.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              {onGoToConnectors && (
                <button
                  type="button"
                  onClick={onGoToConnectors}
                  className="rounded-xl bg-[#141210] px-4 py-2 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer transition-colors"
                >
                  Browse CRM Reports
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-[#141210] hover:bg-stone-50 cursor-pointer"
              >
                Upload CSV File
              </button>
            </div>
          </div>
        ) : innerView === "history" ? (
          <div className="rounded-xl border border-stone-200 bg-white overflow-x-auto">
            {importHistory.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-500">
                No import runs recorded yet.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-stone-100 text-xs">
                <thead className="bg-[#FAF8F5]">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold text-stone-600">
                      Import Date &amp; Time
                    </th>
                    <th className="px-4 py-3 text-left font-semibold text-stone-600">
                      Source
                    </th>
                    <th className="px-4 py-3 text-left font-semibold text-stone-600">
                      Report / File Name
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-stone-600">
                      Fetched
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-stone-600">
                      New
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-stone-600">
                      Updated
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-stone-600">
                      Duplicates Skipped
                    </th>
                    <th className="px-4 py-3 text-right font-semibold text-stone-600">
                      Invalid Skipped
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {importHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-2.5 text-stone-600 whitespace-nowrap">
                        {new Date(h.importedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 border border-stone-200">
                          {h.provider} ·{" "}
                          {h.sourceKind === "csv_file" ? "CSV" : "CRM"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-[#141210]">
                        {h.reportName}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-stone-700">
                        {h.totalFetched}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700 font-semibold">
                        +{h.insertedCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-stone-700">
                        {h.updatedCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                        {h.duplicateCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-stone-500">
                        {h.skippedInvalidCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Clean Source Switcher Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoadingLeads(true);
                  setPage(1);
                  onSelectReportRef({
                    provider: importedReports[0].provider,
                    reportId: "ALL",
                  });
                }}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  activeTarget?.reportId === "ALL"
                    ? "border-[#141210] bg-[#141210] text-white"
                    : "border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100"
                }`}
              >
                <span>All Stored Leads</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTarget?.reportId === "ALL"
                      ? "bg-[#EA580C] text-white"
                      : "bg-stone-200 text-[#141210]"
                  }`}
                >
                  {totalStoredCount}
                </span>
              </button>

              {importedReports.map((item) => {
                const isActive =
                  activeTarget?.provider === item.provider &&
                  activeTarget?.reportId === item.reportId;
                return (
                  <button
                    key={`${item.provider}-${item.reportId}`}
                    type="button"
                    onClick={() => {
                      setLoadingLeads(true);
                      setPage(1);
                      onSelectReportRef({
                        provider: item.provider,
                        reportId: item.reportId,
                      });
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      isActive
                        ? "border-[#EA580C] bg-[#FFF9F4] text-[#141210]"
                        : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    <span className="uppercase text-[10px] font-bold text-[#EA580C]">
                      {item.provider}
                    </span>
                    <span>{item.reportName}</span>
                    <span className="rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                      {item.importedCount}
                    </span>
                  </button>
                );
              })}
            </div>

            {report && (
              <>
                {/* Single Tidy Toolbar: Search Left + Actions Right */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-[#FAF8F5] px-3.5 py-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setPage(1);
                      setAppliedSearch(searchInput);
                    }}
                    className="flex items-center gap-2 flex-1 max-w-md"
                  >
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search by Lead ID, name, email, phone, or company..."
                        className="w-full rounded-lg border border-stone-200 bg-white pl-8 pr-7 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-300"
                      />
                      {(searchInput || appliedSearch) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput("");
                            setAppliedSearch("");
                            setPage(1);
                          }}
                          aria-label="Clear search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                    >
                      Search
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-stone-500 mr-1 hidden xl:inline">
                      {leads.length} of {total.toLocaleString()} leads ·{" "}
                      {report.availableFields.length} fields
                    </span>

                    {!isAllView && (
                      <button
                        type="button"
                        onClick={() => setCustomizerOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#EA580C] cursor-pointer transition-colors"
                      >
                        <Columns3 className="w-3.5 h-3.5" />
                        <span>Columns ({report.selectedColumns.length})</span>
                      </button>
                    )}

                    <a
                      href={exportUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Download className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Export CSV</span>
                    </a>

                    {!isAllView &&
                      report.provider !== "zapier" &&
                      report.provider !== "csv" && (
                        <button
                          type="button"
                          disabled={resyncing}
                          onClick={() => void handleResync()}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              resyncing ? "animate-spin" : ""
                            }`}
                          />
                          <span>Re-Sync</span>
                        </button>
                      )}

                    {!isAllView && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteReport()}
                        aria-label="Remove imported report"
                        title="Delete imported report & its leads"
                        className="inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Clean Table with Sticky Right Action Column */}
                <div className="rounded-xl border border-stone-200 bg-white overflow-x-auto">
                  {loadingLeads ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-xs text-stone-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                      <span>Loading stored leads...</span>
                    </div>
                  ) : leads.length === 0 ? (
                    <div className="py-12 text-center text-xs text-stone-500">
                      No leads matched your search query.
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-stone-100 text-xs">
                      <thead className="bg-[#FAF8F5]">
                        <tr>
                          {report.selectedColumns.map((colKey, idx) => (
                            <th
                              key={colKey}
                              scope="col"
                              className="px-3.5 py-3 text-left font-semibold text-stone-700 whitespace-nowrap"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-[#EA580C] tabular-nums">
                                  #{idx + 1}
                                </span>
                                <span>
                                  {fieldLabelMap.get(colKey) || colKey}
                                </span>
                              </span>
                            </th>
                          ))}
                          <th className="px-3.5 py-3 text-left font-semibold text-stone-700 whitespace-nowrap">
                            Source Report / File
                          </th>
                          <th className="px-3.5 py-3 text-left font-semibold text-stone-700 whitespace-nowrap">
                            Imported
                          </th>
                          <th className="sticky right-0 bg-[#FAF8F5] border-l border-stone-200 px-3 py-3 text-right font-semibold text-stone-700 whitespace-nowrap">
                            Details
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {leads.map((lead) => (
                          <tr
                            key={lead.id}
                            onClick={() => setInspectedLead(lead)}
                            className="group hover:bg-orange-50/35 cursor-pointer transition-colors"
                          >
                            {report.selectedColumns.map((colKey) => {
                              const value =
                                colKey === "external_lead_id"
                                  ? lead.fields?.[colKey] ||
                                    lead.externalLeadId
                                  : lead.fields?.[colKey];
                              const isIdCol = colKey === "external_lead_id";
                              return (
                                <td
                                  key={colKey}
                                  className={`px-3.5 py-2.5 whitespace-nowrap ${
                                    isIdCol
                                      ? "font-mono text-[11px] text-stone-500 max-w-[140px] truncate"
                                      : "text-stone-800 max-w-[200px] truncate"
                                  }`}
                                  title={value || undefined}
                                >
                                  {value && value.trim().length > 0
                                    ? value
                                    : "—"}
                                </td>
                              );
                            })}
                            <td className="px-3.5 py-2.5 whitespace-nowrap text-stone-600 max-w-[190px] truncate">
                              <span className="uppercase text-[10px] font-bold text-[#EA580C] mr-1.5">
                                {lead.provider}
                              </span>
                              <span title={lead.reportName}>
                                {lead.reportName}
                              </span>
                            </td>
                            <td
                              className="px-3.5 py-2.5 text-stone-500 whitespace-nowrap text-[11px]"
                              title={new Date(lead.importedAt).toLocaleString()}
                            >
                              {formatCompactDateTime(lead.importedAt)}
                            </td>
                            <td
                              className="sticky right-0 bg-white group-hover:bg-[#FFF9F4] border-l border-stone-100 px-3 py-2 text-right whitespace-nowrap transition-colors"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setInspectedLead(lead)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:border-orange-300 hover:text-[#EA580C] cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between text-xs text-stone-600 px-1">
                    <span>
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 hover:bg-stone-50 cursor-pointer disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 hover:bg-stone-50 cursor-pointer disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {customizerOpen && report && !isAllView && (
        <CrmColumnCustomizerModal
          key={`${report.provider}-${report.reportId}-${report.updatedAt}`}
          open={customizerOpen}
          reportName={report.reportName}
          availableFields={report.availableFields}
          selectedColumns={report.selectedColumns}
          saving={savingCols}
          onClose={() => setCustomizerOpen(false)}
          onSave={handleSaveColumns}
        />
      )}

      {inspectedLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Stored Lead Complete Details"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100 bg-[#FAF8F5]">
              <div>
                <h4 className="text-base font-bold text-[#141210]">
                  {inspectedLead.displayName || "Lead Record"}
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">
                  Source:{" "}
                  <strong className="uppercase">{inspectedLead.provider}</strong>{" "}
                  · {inspectedLead.reportName} · Imported{" "}
                  {new Date(inspectedLead.importedAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedLead(null)}
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/70 cursor-pointer"
                aria-label="Close lead details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase text-stone-400">
                      CRM Lead ID
                    </p>
                    <p className="font-mono font-semibold text-[#141210] mt-0.5 truncate">
                      {inspectedLead.externalLeadId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyLeadId(inspectedLead.externalLeadId)
                    }
                    className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[10px] font-semibold text-stone-600 hover:text-[#141210] cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    {copiedId ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3">
                  <p className="text-[10px] font-bold uppercase text-stone-400">
                    Last Synced / Updated
                  </p>
                  <p className="font-semibold text-[#141210] mt-0.5">
                    {new Date(inspectedLead.updatedAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500 mb-2.5">
                  All Captured Fields (
                  {Object.keys(inspectedLead.fields || {}).length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Object.entries(inspectedLead.fields || {}).map(
                    ([key, value]) => (
                      <div
                        key={key}
                        className="rounded-xl border border-stone-200/80 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <p className="text-[10px] font-semibold text-stone-400">
                          {fieldLabelMap.get(key) || key}
                        </p>
                        <p className="font-medium text-[#141210] break-words mt-0.5">
                          {value || "—"}
                        </p>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
