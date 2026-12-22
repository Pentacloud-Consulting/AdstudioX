"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  UploadCloud,
  Users,
  Wallet,
} from "lucide-react";
import type {
  AdManagerInsightsPayload,
  AudienceUploadChannel,
  AudienceUploadContext,
  AudienceUploadOutcome,
} from "@/Backend/CRM/audienceUpload.service";
import type { CrmSyncSource } from "@/Backend/CRM/crm.types";

interface AudienceUploadPageProps {
  onOpenAudienceBuilder: () => void;
  onOpenIntegration: (channel: "meta" | "linkedin") => void;
}

const CHANNEL_TABS: {
  id: AudienceUploadChannel;
  label: string;
  helper: string;
}[] = [
  {
    id: "instagram",
    label: "Instagram",
    helper: "Upload imported leads to Meta Ads Manager for Instagram targeting & Lookalikes",
  },
  {
    id: "facebook",
    label: "Facebook",
    helper: "Upload imported leads to Meta Custom Audiences, match rate & Lookalike Audiences",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    helper: "Upload imported leads to LinkedIn Matched Audiences & view campaign metrics",
  },
];

const COUNTRIES = [
  { code: "IN", label: "India (IN)" },
  { code: "US", label: "United States (US)" },
  { code: "AE", label: "UAE (AE)" },
  { code: "GB", label: "United Kingdom (GB)" },
  { code: "SG", label: "Singapore (SG)" },
  { code: "AU", label: "Australia (AU)" },
  { code: "CA", label: "Canada (CA)" },
];

function formatMoney(amount: number | null, currency: string): string {
  if (amount === null || !Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatNum(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return val.toLocaleString();
}

export default function AudienceUploadPage({
  onOpenAudienceBuilder,
  onOpenIntegration,
}: AudienceUploadPageProps): React.ReactElement {
  const [channel, setChannel] = useState<AudienceUploadChannel>("instagram");
  const [context, setContext] = useState<AudienceUploadContext | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(true);
  const [ctxError, setCtxError] = useState<string | null>(null);

  const [selectedReportKey, setSelectedReportKey] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [audienceName, setAudienceName] = useState("AdStudioX Campaign Audience");

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<AudienceUploadOutcome | null>(null);

  const [insights, setInsights] = useState<AdManagerInsightsPayload | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [seedAudienceId, setSeedAudienceId] = useState("");
  const [lookalikeName, setLookalikeName] = useState("Lookalike 1% - CRM Leads");
  const [country, setCountry] = useState("IN");
  const [ratioPercent, setRatioPercent] = useState(1);
  const [creatingLookalike, setCreatingLookalike] = useState(false);
  const [lookalikeError, setLookalikeError] = useState<string | null>(null);
  const [lookalikeSuccess, setLookalikeSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/audience-upload", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            context?: AudienceUploadContext;
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok || !data.context) {
            setCtxError(data.error || "Failed to load upload context.");
            return;
          }
          setContext(data.context);
          if (data.context.importedReports.length > 0) {
            const r = data.context.importedReports[0];
            setSelectedReportKey(`${r.provider}::${r.reportId}`);
          }
          if (data.context.metaAccounts.length > 0) {
            setSelectedAccountId(data.context.metaAccounts[0].id);
          } else if (data.context.linkedInAccounts.length > 0) {
            setSelectedAccountId(data.context.linkedInAccounts[0].id);
          }
        }
      )
      .catch(() => {
        if (active) setCtxError("Network error loading Audience Upload page.");
      })
      .finally(() => {
        if (active) setLoadingCtx(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const accountOptions = useMemo(() => {
    if (!context) return [];
    return channel === "linkedin" ? context.linkedInAccounts : context.metaAccounts;
  }, [context, channel]);

  const isPlatformConnected = useMemo(() => {
    if (!context) return false;
    return channel === "linkedin"
      ? context.linkedInConnected
      : context.metaConnected;
  }, [context, channel]);

  const activeAccountId = useMemo(() => {
    if (accountOptions.some((a) => a.id === selectedAccountId)) {
      return selectedAccountId;
    }
    return accountOptions[0]?.id || "";
  }, [accountOptions, selectedAccountId]);

  const loadInsights = useCallback(
    async (ch: AudienceUploadChannel, accId: string) => {
      if (!accId.trim()) {
        setInsights(null);
        return;
      }
      setLoadingInsights(true);
      setInsightsError(null);
      try {
        const res = await fetch(
          `/api/crm/audience-upload/insights?channel=${encodeURIComponent(ch)}&adAccountId=${encodeURIComponent(accId)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          insights?: AdManagerInsightsPayload;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.insights) {
          setInsightsError(data.error || "Failed to load Ad Manager insights.");
          return;
        }
        setInsights(data.insights);
        const firstCustom = data.insights.audiences.find((a) => !a.isLookalike);
        if (firstCustom) {
          setSeedAudienceId((prev) => prev || firstCustom.id);
        }
      } catch {
        setInsightsError("Network error loading Ad Manager insights.");
      } finally {
        setLoadingInsights(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeAccountId || !isPlatformConnected) return;
    let active = true;
    fetch(
      `/api/crm/audience-upload/insights?channel=${encodeURIComponent(channel)}&adAccountId=${encodeURIComponent(activeAccountId)}`,
      { cache: "no-store" }
    )
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            insights?: AdManagerInsightsPayload;
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok || !data.insights) {
            setInsightsError(data.error || "Failed to load Ad Manager insights.");
            return;
          }
          setInsightsError(null);
          setInsights(data.insights);
          const firstCustom = data.insights.audiences.find((a) => !a.isLookalike);
          if (firstCustom) {
            setSeedAudienceId(firstCustom.id);
          }
        }
      )
      .catch(() => {
        if (active) setInsightsError("Network error loading Ad Manager insights.");
      })
      .finally(() => {
        if (active) setLoadingInsights(false);
      });
    return () => {
      active = false;
    };
  }, [channel, activeAccountId, isPlatformConnected]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReportKey || !activeAccountId || !audienceName.trim()) return;
    const [reportProvider, reportId] = selectedReportKey.split("::");
    setUploading(true);
    setUploadProgress(22);
    setUploadError(null);
    setOutcome(null);

    const timer = window.setInterval(() => {
      setUploadProgress((p) => (p < 85 ? p + 12 : p));
    }, 350);

    try {
      const res = await fetch("/api/crm/audience-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          reportProvider: reportProvider as CrmSyncSource,
          reportId,
          adAccountId: activeAccountId,
          audienceName: audienceName.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: AudienceUploadOutcome;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.result) {
        setUploadError(data.error || "Upload to Ad Manager failed.");
        setUploadProgress(0);
        return;
      }
      setUploadProgress(100);
      setOutcome(data.result);
      setSeedAudienceId(data.result.audienceId);
      await loadInsights(channel, activeAccountId);
    } catch {
      setUploadError("Network error uploading leads to Ad Manager.");
      setUploadProgress(0);
    } finally {
      window.clearInterval(timer);
      setUploading(false);
    }
  };

  const handleCreateLookalike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccountId || !seedAudienceId || !lookalikeName.trim()) return;
    setCreatingLookalike(true);
    setLookalikeError(null);
    setLookalikeSuccess(null);
    try {
      const res = await fetch("/api/crm/audience-upload/lookalike", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adAccountId: activeAccountId,
          originAudienceId: seedAudienceId,
          name: lookalikeName.trim(),
          country,
          ratioPercent,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        lookalike?: { id: string; name: string; country: string; ratioPercent: number };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.lookalike) {
        setLookalikeError(data.error || "Could not create Lookalike Audience.");
        return;
      }
      setLookalikeSuccess(
        `Lookalike "${data.lookalike.name}" (${data.lookalike.ratioPercent}% ${data.lookalike.country}) created (ID: ${data.lookalike.id}).`
      );
      await loadInsights(channel, activeAccountId);
    } catch {
      setLookalikeError("Network error creating Lookalike Audience.");
    } finally {
      setCreatingLookalike(false);
    }
  };

  const customAudiences = (insights?.audiences ?? []).filter((a) => !a.isLookalike);
  const lookalikeAudiences = (insights?.audiences ?? []).filter((a) => a.isLookalike);

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
            Growth &amp; Insights · Ad Manager Sync
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Audience Upload &amp; Lookalike
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Send imported leads from Audience Builder to Instagram, Facebook, or LinkedIn Ad Manager, inspect match verification &amp; Lookalikes, and track live campaign spend.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAudienceBuilder}
          className="px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 cursor-pointer self-start sm:self-center"
        >
          Open Audience Builder
        </button>
      </div>

      {ctxError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {ctxError}
        </div>
      )}

      {/* 3 Platform Tabs: Instagram | Facebook | LinkedIn */}
      <div className="flex flex-wrap gap-2">
        {CHANNEL_TABS.map((tab) => {
          const active = channel === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setChannel(tab.id);
                setOutcome(null);
                setUploadError(null);
                setLookalikeError(null);
                setLookalikeSuccess(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                active
                  ? "bg-[#141210] text-white border-[#141210] shadow-sm"
                  : "bg-[#FFFBF7] text-stone-600 border-orange-200 hover:bg-orange-50"
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loadingCtx ? (
        <div className="flex items-center gap-2 py-8 text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          <span>Loading imported reports and connected ad accounts...</span>
        </div>
      ) : (
        <>
          {!isPlatformConnected && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
              <span>
                <strong>
                  {channel === "linkedin" ? "LinkedIn" : "Meta (FB / IG)"}
                </strong>{" "}
                Ad Account is not connected yet for this workspace. Connect it first to upload audiences and view live campaigns.
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenIntegration(channel === "linkedin" ? "linkedin" : "meta")
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3.5 py-2 text-white font-semibold shrink-0 cursor-pointer"
              >
                Connect {channel === "linkedin" ? "LinkedIn" : "Meta"}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Step 1: Upload Imported Report to Ad Manager */}
          <form
            onSubmit={(e) => void handleUpload(e)}
            className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#141210]">
                  1. Upload Imported Report Data to{" "}
                  {channel === "linkedin"
                    ? "LinkedIn Campaign Manager"
                    : `Meta Ads Manager (${channel === "instagram" ? "Instagram" : "Facebook"})`}
                </h2>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  {CHANNEL_TABS.find((t) => t.id === channel)?.helper}
                </p>
              </div>
              {activeAccountId && (
                <button
                  type="button"
                  disabled={loadingInsights}
                  onClick={() => void loadInsights(channel, activeAccountId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${loadingInsights ? "animate-spin" : ""}`}
                  />
                  Refresh Ad Manager
                </button>
              )}
            </div>

            {context && context.importedReports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-orange-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-stone-600">
                  No imported reports found in Audience Builder yet. Import a HubSpot, Zoho, or CSV lead list first.
                </span>
                <button
                  type="button"
                  onClick={onOpenAudienceBuilder}
                  className="rounded-xl border border-orange-200 bg-[#FFF9F4] px-3 py-1.5 font-semibold text-[#EA580C] cursor-pointer shrink-0"
                >
                  Go to Audience Builder
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Imported Report (from Audience Builder)
                  </label>
                  <select
                    value={selectedReportKey}
                    onChange={(e) => setSelectedReportKey(e.target.value)}
                    className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
                  >
                    {(context?.importedReports ?? []).map((r) => (
                      <option
                        key={`${r.provider}::${r.reportId}`}
                        value={`${r.provider}::${r.reportId}`}
                      >
                        {r.reportName} ({r.importedCount} leads · {r.provider})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Target Ad Account
                  </label>
                  <select
                    value={activeAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    disabled={accountOptions.length === 0}
                    className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2 disabled:bg-stone-100"
                  >
                    {accountOptions.length === 0 ? (
                      <option value="">No ad account connected</option>
                    ) : (
                      accountOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.id})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Audience Name in Ad Manager
                  </label>
                  <input
                    type="text"
                    value={audienceName}
                    onChange={(e) => setAudienceName(e.target.value)}
                    className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
                  />
                </div>
              </div>
            )}

            {(uploading || uploadProgress > 0) && (
              <div className="rounded-xl border border-orange-200/80 bg-white p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#141210]">
                  <span>
                    {uploading
                      ? "Hashing emails in memory & uploading to Ad Manager..."
                      : "Upload complete"}
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-orange-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#F97316] transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {uploadError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                {uploadError}
              </div>
            )}

            {/* Verification & Match Chart */}
            {outcome && (
              <div className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Uploaded to {outcome.channel.toUpperCase()} (Audience ID:{" "}
                      {outcome.audienceId})
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-500">
                    {outcome.deliveryStatus ||
                      outcome.operationStatus ||
                      "Submitted to Ad Manager"}
                  </span>
                </div>

                {/* Bar Chart */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3">
                    <p className="text-[10px] uppercase text-stone-500 font-semibold">
                      Total Report Leads
                    </p>
                    <p className="text-lg font-bold text-[#141210]">
                      {outcome.totalLeads}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3">
                    <p className="text-[10px] uppercase text-stone-500 font-semibold">
                      Valid &amp; Uploaded
                    </p>
                    <p className="text-lg font-bold text-emerald-700">
                      {outcome.uploadedCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3">
                    <p className="text-[10px] uppercase text-stone-500 font-semibold">
                      Skipped / Invalid
                    </p>
                    <p className="text-lg font-bold text-amber-700">
                      {outcome.skippedCount + outcome.failedCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3">
                    <p className="text-[10px] uppercase text-stone-500 font-semibold">
                      Platform Match Rate
                    </p>
                    <p className="text-lg font-bold text-[#EA580C]">
                      {outcome.matchRatePercent !== null
                        ? `${outcome.matchRatePercent}%`
                        : "Populating..."}
                    </p>
                    <p className="text-[10px] text-stone-400">
                      {outcome.matchLowerBound !== null
                        ? `~${formatNum(outcome.matchLowerBound)}–${formatNum(outcome.matchUpperBound)} matched`
                        : "Platform verifies in 24–48 hrs"}
                    </p>
                  </div>
                </div>

                {/* Visual Ratio Bar */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600">
                    <BarChart3 className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span>Upload &amp; Verification Breakdown</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-stone-100 overflow-hidden flex">
                    <div
                      className="bg-emerald-500 h-full"
                      style={{
                        width: `${Math.round((outcome.uploadedCount / Math.max(1, outcome.totalLeads)) * 100)}%`,
                      }}
                      title={`Uploaded: ${outcome.uploadedCount}`}
                    />
                    <div
                      className="bg-amber-400 h-full"
                      style={{
                        width: `${Math.round(((outcome.skippedCount + outcome.failedCount) / Math.max(1, outcome.totalLeads)) * 100)}%`,
                      }}
                      title={`Skipped/Failed: ${outcome.skippedCount + outcome.failedCount}`}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  uploading ||
                  !isPlatformConnected ||
                  !selectedReportKey ||
                  !activeAccountId ||
                  !audienceName.trim()
                }
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{uploading ? "Uploading..." : "Send to Ad Manager"}</span>
              </button>
            </div>
          </form>

          {/* Step 2: Lookalike Audiences */}
          <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#EA580C]" />
                  <h2 className="text-sm font-bold text-[#141210]">
                    2. Lookalike Audiences
                  </h2>
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  <strong>What is a Lookalike?</strong> Meta takes your uploaded CRM leads (seed audience) and automatically finds new people with similar profiles &amp; buying behavior in your target country (1% = closest match, 10% = broadest reach).
                </p>
              </div>
            </div>

            {channel === "linkedin" ? (
              <div className="rounded-xl border border-orange-200/70 bg-white px-4 py-3 text-stone-600">
                {insights?.lookalikeNote ||
                  "LinkedIn retired Classic Lookalike Audiences in favor of Predictive Audiences inside LinkedIn Campaign Manager."}
              </div>
            ) : (
              <>
                <form
                  onSubmit={(e) => void handleCreateLookalike(e)}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <div>
                    <label className="block font-semibold text-[#141210] mb-1">
                      Seed Custom Audience
                    </label>
                    <select
                      value={seedAudienceId}
                      onChange={(e) => setSeedAudienceId(e.target.value)}
                      disabled={customAudiences.length === 0}
                      className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2 disabled:bg-stone-100"
                    >
                      {customAudiences.length === 0 ? (
                        <option value="">Upload a Custom Audience first</option>
                      ) : (
                        customAudiences.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({a.id})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#141210] mb-1">
                      Target Country
                    </label>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#141210] mb-1">
                      Similarity Size ({ratioPercent}%)
                    </label>
                    <select
                      value={ratioPercent}
                      onChange={(e) => setRatioPercent(Number(e.target.value))}
                      className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}% {pct === 1 ? "(Highest similarity)" : pct >= 7 ? "(Broadest reach)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#141210] mb-1">
                      Lookalike Name
                    </label>
                    <input
                      type="text"
                      value={lookalikeName}
                      onChange={(e) => setLookalikeName(e.target.value)}
                      className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={
                        creatingLookalike ||
                        !isPlatformConnected ||
                        !activeAccountId ||
                        !seedAudienceId ||
                        !lookalikeName.trim()
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-[#141210] px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      {creatingLookalike ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Users className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {creatingLookalike
                          ? "Creating Lookalike..."
                          : "Create Lookalike Audience"}
                      </span>
                    </button>
                  </div>
                </form>

                {lookalikeError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                    {lookalikeError}
                  </div>
                )}
                {lookalikeSuccess && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                    {lookalikeSuccess}
                  </div>
                )}

                {lookalikeAudiences.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-orange-200/70 bg-white">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-orange-100 bg-[#FFF9F4] text-[10px] font-semibold uppercase text-stone-500">
                          <th className="px-3 py-2">Lookalike Audience</th>
                          <th className="px-3 py-2">Country / %</th>
                          <th className="px-3 py-2">Estimated Reach</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-100/70">
                        {lookalikeAudiences.map((la) => (
                          <tr key={la.id}>
                            <td className="px-3 py-2">
                              <p className="font-semibold text-[#141210]">{la.name}</p>
                              <p className="text-[10px] font-mono text-stone-500">
                                ID: {la.id}
                              </p>
                            </td>
                            <td className="px-3 py-2">
                              {la.lookalikeCountry || "—"} ·{" "}
                              {la.lookalikeRatio ? `${la.lookalikeRatio}%` : "—"}
                            </td>
                            <td className="px-3 py-2">
                              {la.approximateLower !== null
                                ? `${formatNum(la.approximateLower)} – ${formatNum(la.approximateUpper)}`
                                : "Populating"}
                            </td>
                            <td className="px-3 py-2 text-stone-600">
                              {la.deliveryStatus || la.operationStatus || "Active"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Step 3: Live Ad Manager Balance & Campaigns Status */}
          <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#EA580C]" />
                <h2 className="text-sm font-bold text-[#141210]">
                  3. Live Ad Manager Balance &amp; Campaign Status
                </h2>
              </div>
              {loadingInsights && (
                <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
              )}
            </div>

            {insightsError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                {insightsError}
              </div>
            )}

            {insights?.balance && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-orange-100 bg-white p-3">
                  <p className="text-[10px] uppercase text-stone-500 font-semibold flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-[#EA580C]" />
                    Account Status
                  </p>
                  <p className="text-sm font-bold text-[#141210] mt-1">
                    {insights.balance.accountStatus}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-100 bg-white p-3">
                  <p className="text-[10px] uppercase text-stone-500 font-semibold">
                    Current Balance Due
                  </p>
                  <p className="text-sm font-bold text-[#141210] mt-1">
                    {formatMoney(insights.balance.balance, insights.balance.currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-100 bg-white p-3">
                  <p className="text-[10px] uppercase text-stone-500 font-semibold">
                    Total Spent
                  </p>
                  <p className="text-sm font-bold text-[#EA580C] mt-1">
                    {formatMoney(
                      insights.balance.amountSpent,
                      insights.balance.currency
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-100 bg-white p-3">
                  <p className="text-[10px] uppercase text-stone-500 font-semibold">
                    Spend Cap
                  </p>
                  <p className="text-sm font-bold text-[#141210] mt-1">
                    {formatMoney(insights.balance.spendCap, insights.balance.currency)}
                  </p>
                </div>
              </div>
            )}

            {insights && insights.campaigns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-orange-200 bg-white px-4 py-6 text-center text-stone-500">
                No campaigns found in this Ad Account yet.
              </div>
            ) : insights ? (
              <div className="overflow-x-auto rounded-xl border border-orange-200/70 bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-orange-100 bg-[#FFF9F4] text-[10px] font-semibold uppercase text-stone-500">
                      <th className="px-3 py-2.5">Campaign</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Budget</th>
                      <th className="px-3 py-2.5 text-right">Spend (30d)</th>
                      <th className="px-3 py-2.5 text-right">Reach</th>
                      <th className="px-3 py-2.5 text-right">Clicks</th>
                      <th className="px-3 py-2.5 text-right">Leads</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-100/70">
                    {insights.campaigns.map((c) => {
                      const isActive =
                        c.effectiveStatus.toUpperCase() === "ACTIVE";
                      return (
                        <tr key={c.id} className="hover:bg-orange-50/40">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-[#141210]">{c.name}</p>
                            <p className="text-[10px] text-stone-400">
                              {c.objective || c.id}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-stone-100 text-stone-600 border-stone-200"
                              }`}
                            >
                              {c.effectiveStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatMoney(
                              c.dailyBudget ?? c.lifetimeBudget,
                              insights.balance?.currency || "USD"
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#EA580C]">
                            {formatMoney(
                              c.spend,
                              insights.balance?.currency || "USD"
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatNum(c.reach ?? c.impressions)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatNum(c.clicks)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#141210]">
                            {formatNum(c.leads)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}

