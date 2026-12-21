"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";

export interface AdReportDailyRow {
  date: string;
  impressions: number;
  clicks: number;
  spend: number;
}

export interface AdReportData {
  totals: {
    impressions: number;
    clicks: number;
    spend: number;
    currency: string | null;
  };
  daily: AdReportDailyRow[];
}

interface Props {
  accountId: string;
  accountName: string;
  accountCurrency: string;
  days: 7 | 30 | 90;
  cachedReport?: AdReportData;
  onCacheReport: (key: string, report: AdReportData) => void;
  onClose: () => void;
}

function mapReportErrorMessage(status: number, code?: string): string {
  if (
    status === 401 ||
    code === "unauthorized" ||
    code === "no_connection" ||
    code === "needs_reconnect"
  ) {
    return "LinkedIn is not connected or needs to be reconnected.";
  }
  if (status === 403 || code === "forbidden" || code === "missing_scope") {
    return "You don't have permission to view reports";
  }
  if (status === 404 || code === "ad_account_not_found") {
    return "This ad account isn't enabled for reporting yet. Ask your admin to add it in the LinkedIn developer settings";
  }
  if (status === 429 || code === "rate_limited") {
    return "Too many requests. Try again in a few minutes";
  }
  return "Unable to load the ad report right now. Please try again.";
}

function formatSpend(amount: number, currency: string | null): string {
  const code = currency || "USD";
  return `${code} ${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function LinkedInAdReportPanel({
  accountId,
  accountName,
  accountCurrency,
  days,
  cachedReport,
  onCacheReport,
  onClose,
}: Props) {
  const cacheKey = `${accountId}:${days}`;
  const [state, setState] = useState<{
    key: string;
    report: AdReportData | null;
    loading: boolean;
    error: string | null;
  }>({
    key: cacheKey,
    report: cachedReport ?? null,
    loading: !cachedReport,
    error: null,
  });

  const fetchReport = useCallback(
    async (forceRefresh: boolean) => {
      if (!forceRefresh && cachedReport) return;

      setState({
        key: cacheKey,
        report: null,
        loading: true,
        error: null,
      });

      try {
        const res = await fetch(
          `/api/integrations/linkedin/analytics?adAccountId=${encodeURIComponent(
            accountId
          )}&days=${days}`,
          { cache: "no-store" }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          report?: AdReportData;
        };

        if (!res.ok || !data.ok || !data.report) {
          setState({
            key: cacheKey,
            report: null,
            loading: false,
            error: mapReportErrorMessage(res.status, data.code),
          });
          return;
        }

        setState({
          key: cacheKey,
          report: data.report,
          loading: false,
          error: null,
        });
        onCacheReport(cacheKey, data.report);
      } catch {
        setState({
          key: cacheKey,
          report: null,
          loading: false,
          error: "Unable to load the ad report right now. Please try again.",
        });
      }
    },
    [accountId, days, cacheKey, cachedReport, onCacheReport]
  );

  useEffect(() => {
    if (cachedReport) return;
    let active = true;

    fetch(
      `/api/integrations/linkedin/analytics?adAccountId=${encodeURIComponent(
        accountId
      )}&days=${days}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          report?: AdReportData;
        };
        if (!active) return;
        if (!res.ok || !data.ok || !data.report) {
          setState({
            key: cacheKey,
            report: null,
            loading: false,
            error: mapReportErrorMessage(res.status, data.code),
          });
          return;
        }
        setState({
          key: cacheKey,
          report: data.report,
          loading: false,
          error: null,
        });
        onCacheReport(cacheKey, data.report);
      })
      .catch(() => {
        if (!active) return;
        setState({
          key: cacheKey,
          report: null,
          loading: false,
          error: "Unable to load the ad report right now. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [accountId, days, cacheKey, cachedReport, onCacheReport]);

  const report = cachedReport ?? (state.key === cacheKey ? state.report : null);
  const loading = !cachedReport && (state.key !== cacheKey || state.loading);
  const error = !cachedReport && state.key === cacheKey ? state.error : null;

  const currency = report?.totals.currency || accountCurrency;
  const isEmpty =
    report !== null &&
    report.daily.length === 0 &&
    report.totals.impressions === 0 &&
    report.totals.clicks === 0 &&
    report.totals.spend === 0;

  return (
    <div className="mt-4 rounded-xl border border-orange-200 bg-white p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 border-b border-orange-100 pb-3">
        <div>
          <h4 className="text-xs font-semibold text-[#141210]">
            {accountName} — Last {days} days
          </h4>
          <p className="text-[11px] text-stone-500">
            Campaign performance summary
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchReport(true)}
            aria-label="Refresh report"
            title="Refresh report"
            className="p-1.5 rounded-lg border border-orange-200 bg-[#FFFBF7] text-stone-600 hover:text-[#EA580C] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report"
            title="Close report"
            className="p-1.5 rounded-lg border border-orange-200 bg-[#FFFBF7] text-stone-600 hover:text-[#141210] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse" aria-busy="true">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-lg border border-orange-100 bg-[#FFFBF7] p-3 h-16"
              />
            ))}
          </div>
          <div className="rounded-lg border border-orange-100 bg-[#FFFBF7] h-28" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          {error}
        </div>
      ) : isEmpty ? (
        <div className="rounded-lg border border-orange-100 bg-[#FFFBF7] px-4 py-5 text-center text-xs text-stone-500">
          No ad activity in this period.
        </div>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-orange-100 bg-[#FFFBF7] p-3">
              <p className="text-[11px] text-stone-500">Impressions</p>
              <p className="text-base font-semibold text-[#141210] mt-0.5">
                {report.totals.impressions.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-orange-100 bg-[#FFFBF7] p-3">
              <p className="text-[11px] text-stone-500">Clicks</p>
              <p className="text-base font-semibold text-[#141210] mt-0.5">
                {report.totals.clicks.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-orange-100 bg-[#FFFBF7] p-3">
              <p className="text-[11px] text-stone-500">Spend</p>
              <p className="text-base font-semibold text-[#141210] mt-0.5">
                {formatSpend(report.totals.spend, currency)}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-orange-100 overflow-hidden">
            <div className="max-h-60 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFFBF7] text-stone-500 border-b border-orange-100 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium text-right">
                      Impressions
                    </th>
                    <th className="px-3 py-2 font-medium text-right">Clicks</th>
                    <th className="px-3 py-2 font-medium text-right">Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-orange-50 text-[#141210]">
                  {report.daily.map((row) => (
                    <tr key={row.date} className="hover:bg-[#FFFBF7]">
                      <td className="px-3 py-2 font-medium">{row.date}</td>
                      <td className="px-3 py-2 text-right">
                        {row.impressions.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {row.clicks.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {formatSpend(row.spend, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
