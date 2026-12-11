"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  LogOut,
  Users,
} from "lucide-react";
import LinkedInAudienceBuilder, {
  type BuilderAdAccount,
} from "@/Frontend/DashBoard/DashBoard/Linkedin/LinkedInAudienceBuilder";

interface LinkedInStatus {
  ok: boolean;
  connected: boolean;
  status: string;
  grantedScopes: string[];
  accessTokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  adAccounts: BuilderAdAccount[];
  storageConnected: boolean;
  storageProvider: string | null;
}

interface ApiResult {
  ok?: boolean;
  error?: string;
  report?: {
    metrics: {
      impressions: number;
      clicks: number;
      spend: number;
      currency: string | null;
    };
  };
}

export default function LinkedInAdsIntegration() {
  const [status, setStatus] = useState<LinkedInStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedAccount, setSelectedAccount] =
    useState<BuilderAdAccount | null>(null);
  const [reportAccountId, setReportAccountId] = useState<string | null>(null);
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [days, setDays] = useState<7 | 30 | 90>(30);

  const fetchStatus = useCallback(async () => {
    const response = await fetch("/api/integrations/linkedin/status", {
      cache: "no-store",
    });
    const data = (await response.json()) as LinkedInStatus & {
      error?: string;
    };
    if (!response.ok || !data.ok) {
      throw new Error(data.error || "Could not load LinkedIn connection.");
    }
    return data;
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setStatus(await fetchStatus());
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not load LinkedIn connection."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  useEffect(() => {
    let active = true;
    fetchStatus()
      .then((data) => {
        if (!active) return;
        setStatus(data);

        const callbackUrl = new URL(window.location.href);
        const callbackStatus = callbackUrl.searchParams.get("linkedin");
        if (callbackStatus === "connected") {
          setReportMessage("LinkedIn Ads account connected.");
        } else if (callbackStatus === "error") {
          const reason =
            callbackUrl.searchParams.get("reason") || "unknown error";
          setErrorMessage(
            reason === "oauth_not_configured"
              ? "LinkedIn OAuth is not configured for this deployment. Set LINKEDIN_ADS_CLIENT_ID and LINKEDIN_ADS_CLIENT_SECRET to valid LinkedIn app credentials in the deployment environment, then redeploy (or restart the local dev server)."
              : `LinkedIn connection failed (${reason}).`
          );
        }
        if (callbackStatus) {
          callbackUrl.searchParams.delete("linkedin");
          callbackUrl.searchParams.delete("reason");
          window.history.replaceState(window.history.state, "", callbackUrl);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load LinkedIn connection."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchStatus]);

  const handleDisconnect = async () => {
    setBusy(true);
    setErrorMessage(null);
    setReportMessage(null);
    try {
      const response = await fetch("/api/integrations/linkedin/disconnect", {
        method: "POST",
      });
      const data = (await response.json()) as ApiResult;
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not disconnect LinkedIn.");
      }
      setSelectedAccount(null);
      setReportMessage("LinkedIn Ads account disconnected.");
      await loadStatus();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not disconnect LinkedIn."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportReport = async (account: BuilderAdAccount) => {
    setReportAccountId(account.accountId);
    setErrorMessage(null);
    setReportMessage(null);
    try {
      const response = await fetch("/api/integrations/linkedin/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adAccountId: account.accountId, days }),
      });
      const data = (await response.json()) as ApiResult;
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not export LinkedIn report.");
      }
      const metrics = data.report?.metrics;
      setReportMessage(
        metrics
          ? `Stored ${days}-day report: ${metrics.impressions} impressions, ${metrics.clicks} clicks, ${metrics.spend} ${metrics.currency ?? ""}.`
          : "LinkedIn report was written to your storage."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not export LinkedIn report."
      );
    } finally {
      setReportAccountId(null);
    }
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)]">
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-3">
            <BarChart3 className="w-3 h-3" />
            LinkedIn Advertising API
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            LinkedIn Campaign Manager
          </h1>
          <p className="text-sm text-stone-500 mt-1 max-w-2xl">
            Connect an Ads account, build Matched Audiences, and export account
            reports directly to your connected storage.
          </p>
        </div>

        {status?.connected ? (
          <button
            type="button"
            onClick={handleDisconnect}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFF9F4] border border-orange-300 text-[#EA580C] text-xs font-semibold disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            Disconnect
          </button>
        ) : (
          <a
            href="/v1/auth/linkedin"
            aria-disabled={loading}
            className={`inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] ${
              loading ? "pointer-events-none opacity-50" : ""
            }`}
          >
            Connect LinkedIn Ads
          </a>
        )}
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}
      {reportMessage && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {reportMessage}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-xs">
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
          <span className="text-stone-500 block mb-1">Connection</span>
          <strong className="text-sm text-[#141210]">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking…
              </span>
            ) : status?.connected ? (
              "Connected"
            ) : (
              "Not connected"
            )}
          </strong>
        </div>
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
          <span className="text-stone-500 block mb-1">Ad accounts</span>
          <strong className="text-sm text-[#141210]">
            {status?.adAccounts.length ?? 0}
          </strong>
        </div>
        <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
          <span className="text-stone-500 block mb-1">Report destination</span>
          <strong className="text-sm text-[#EA580C]">
            {status?.storageConnected
              ? `Connected (${status.storageProvider})`
              : "Connect storage first"}
          </strong>
        </div>
      </div>

      {!loading && status?.connected && (
        <div className="mt-6 space-y-4">
          {status.grantedScopes.includes("rw_dmp_segments") ? null : (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Matched Audiences permission is missing. Disconnect and reconnect
              after enabling the required LinkedIn Ads scope.
            </p>
          )}

          {status.adAccounts.length === 0 ? (
            <p className="text-sm text-stone-500">
              No LinkedIn ad accounts were returned for this connection.
            </p>
          ) : (
            <div className="space-y-3">
              {status.adAccounts.map((account) => (
                <article
                  key={account.accountId}
                  className="rounded-xl border border-orange-100 bg-[#FFFBF7] p-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[#141210]">
                        {account.name}
                      </h2>
                      <p className="mt-1 text-xs text-stone-500">
                        Account {account.accountId} · {account.status} ·{" "}
                        {account.currency}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAccount((current) =>
                            current?.accountId === account.accountId
                              ? null
                              : account
                          )
                        }
                        disabled={!status.grantedScopes.includes("rw_dmp_segments")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-[#EA580C] disabled:opacity-50"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Build audience
                      </button>
                      <select
                        aria-label="Report date range"
                        value={days}
                        onChange={(event) =>
                          setDays(Number(event.target.value) as 7 | 30 | 90)
                        }
                        className="rounded-lg border border-orange-200 bg-white px-2 py-2 text-xs"
                      >
                        <option value={7}>7 days</option>
                        <option value={30}>30 days</option>
                        <option value={90}>90 days</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleExportReport(account)}
                        disabled={
                          !status.grantedScopes.includes("r_ads_reporting") ||
                          !status.storageConnected ||
                          reportAccountId === account.accountId
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {reportAccountId === account.accountId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <BarChart3 className="w-3.5 h-3.5" />
                        )}
                        Export to my storage
                      </button>
                    </div>
                  </div>
                  {!status.grantedScopes.includes("r_ads_reporting") && (
                    <p className="mt-2 text-xs text-amber-700">
                      Reporting permission is missing. Reconnect after enabling
                      the reporting scope.
                    </p>
                  )}
                  {selectedAccount?.accountId === account.accountId && (
                    <div className="mt-4">
                      <LinkedInAudienceBuilder
                        account={account}
                        guardedCompanyAccountName=""
                        onClose={() => setSelectedAccount(null)}
                      />
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          <p className="flex items-center gap-2 text-xs text-stone-500">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            Access tokens are encrypted at rest; contact emails are hashed in
            memory before audience upload.
          </p>
        </div>
      )}
    </section>
  );
}
