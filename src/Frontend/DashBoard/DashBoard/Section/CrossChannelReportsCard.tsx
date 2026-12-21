"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Download,
  FileText,
  Loader2,
  Mail,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  ReportFormat,
  ReportFrequency,
  ScheduledReportConfig,
} from "@/Backend/Reporting/export-reports.service";
import type { DaysRange } from "./types";

interface CrossChannelReportsCardProps {
  days: DaysRange;
}

export default function CrossChannelReportsCard({
  days,
}: CrossChannelReportsCardProps): React.ReactElement {
  const [schedules, setSchedules] = useState<ScheduledReportConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("Weekly Executive Summary");
  const [frequency, setFrequency] = useState<ReportFrequency>("weekly");
  const [format, setFormat] = useState<ReportFormat>("pdf");
  const [recipientEmail, setRecipientEmail] = useState("");

  const loadSchedules = useCallback(async () => {
    try {
      const res = await fetch("/api/reporting/schedules", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        schedules?: ScheduledReportConfig[];
      };
      if (data.ok) {
        setSchedules(data.schedules || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/reporting/schedules", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { ok?: boolean; schedules?: ScheduledReportConfig[] }) => {
        if (active && data.ok) {
          setSchedules(data.schedules || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleExportPdf = () => {
    const win = window.open(
      `/api/reporting/export?format=html&days=${days}`,
      "_blank",
      "noopener,noreferrer"
    );
    if (win) {
      win.addEventListener("load", () => {
        win.print();
      });
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/reporting/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          frequency,
          format,
          days,
          recipients: [recipientEmail.trim()],
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to save schedule.");
        return;
      }
      setRecipientEmail("");
      setShowScheduleForm(false);
      await loadSchedules();
    } catch {
      setError("Network error saving schedule.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/reporting/schedules?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadSchedules();
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#141210]">
            Cross-Channel Reports (CSV, PDF &amp; Scheduled Email)
          </h3>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Export unified Facebook, Instagram &amp; LinkedIn performance for the last {days} days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href={`/api/reporting/export?format=csv&days=${days}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3 py-2 font-semibold text-[#141210] hover:border-[#EA580C] hover:text-[#EA580C]"
          >
            <Download className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Download CSV</span>
          </a>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3 py-2 font-semibold text-[#141210] hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Export PDF</span>
          </button>

          <a
            href={`mailto:?subject=${encodeURIComponent(
              `AdStudioX Cross-Channel Report (Last ${days} Days)`
            )}&body=${encodeURIComponent(
              `View or download the latest ${days}-day cross-channel report from AdStudioX.`
            )}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3 py-2 font-semibold text-[#141210] hover:border-[#EA580C] hover:text-[#EA580C]"
          >
            <Mail className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Email Report</span>
          </a>

          <button
            type="button"
            onClick={() => setShowScheduleForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-2 font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {showScheduleForm && (
        <form
          onSubmit={(e) => void handleCreateSchedule(e)}
          className="rounded-xl border border-orange-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Report title"
            className="rounded-lg border border-orange-200 px-3 py-2"
          />
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as ReportFrequency)}
            className="rounded-lg border border-orange-200 px-3 py-2 bg-white"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ReportFormat)}
            className="rounded-lg border border-orange-200 px-3 py-2 bg-white"
          >
            <option value="pdf">PDF Summary</option>
            <option value="csv">CSV Attachment</option>
          </select>
          <div className="flex gap-2">
            <input
              type="email"
              required
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="client@company.com"
              className="flex-1 min-w-0 rounded-lg border border-orange-200 px-3 py-2"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#EA580C] px-3 py-2 font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {saving ? "..." : "Save"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
          <span>Loading scheduled reports...</span>
        </div>
      ) : schedules.length > 0 ? (
        <div className="space-y-2">
          {schedules.map((sch) => (
            <div
              key={sch.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-orange-100 bg-white px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarClock className="w-4 h-4 text-[#EA580C] shrink-0" />
                <div className="min-w-0">
                  <span className="font-semibold text-[#141210]">
                    {sch.name}
                  </span>
                  <span className="ml-2 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C] uppercase">
                    {sch.frequency} · {sch.format}
                  </span>
                  <p className="text-[11px] text-stone-500 truncate">
                    To: {sch.recipients.join(", ")} · Next:{" "}
                    {new Date(sch.nextRunAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(sch.id)}
                aria-label="Delete scheduled report"
                className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

