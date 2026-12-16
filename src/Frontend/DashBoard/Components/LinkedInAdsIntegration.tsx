"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Eye,
  Loader2,
  Share2,
  Users,
} from "lucide-react";
import { getLinkedInConnectAction } from "@/Backend/lib/linkedin/feed-utils";
import LinkedInAudienceBuilder, {
  type BuilderAdAccount,
} from "@/Frontend/DashBoard/DashBoard/Linkedin/LinkedInAudienceBuilder";
import LinkedInAdReportPanel, {
  type AdReportData,
} from "@/Frontend/DashBoard/Components/LinkedInAdReportPanel";
import LinkedInCommunityPanel, {
  type LinkedInCommunityStatus,
  type LinkedInMemberStatus,
} from "@/Frontend/DashBoard/Components/LinkedInCommunityPanel";

interface LinkedInPermissions {
  canConnect: boolean;
  canDisconnect: boolean;
  canPublish: boolean;
  canComment: boolean;
  canViewAnalytics: boolean;
  canManageAudiences: boolean;
}

interface LinkedInStatus {
  ok: boolean;
  devMode?: boolean;
  memberEnabled?: boolean;
  role?: string;
  permissions?: LinkedInPermissions;
  connected: boolean;
  status: string;
  grantedScopes: string[];
  connectedByUserId?: string | null;
  connectedAt?: string | null;
  accessTokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  adAccounts: BuilderAdAccount[];
  storageConnected: boolean;
  storageProvider: string | null;
  community?: LinkedInCommunityStatus;
  member?: LinkedInMemberStatus;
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
  const [adsDisconnectBusy, setAdsDisconnectBusy] = useState(false);
  const [communityDisconnectBusy, setCommunityDisconnectBusy] = useState(false);
  const [memberDisconnectBusy, setMemberDisconnectBusy] = useState(false);
  const [selectedAccount, setSelectedAccount] =
    useState<BuilderAdAccount | null>(null);
  const [reportAccountId, setReportAccountId] = useState<string | null>(null);
  const [viewReportAccountId, setViewReportAccountId] = useState<string | null>(
    null
  );
  const [reportCache, setReportCache] = useState<Record<string, AdReportData>>(
    {}
  );
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [linkedInTab, setLinkedInTab] = useState<
    "connections" | "ads" | "pages"
  >("connections");

  const handleCacheReport = useCallback(
    (key: string, report: AdReportData) => {
      setReportCache((prev) => ({ ...prev, [key]: report }));
    },
    []
  );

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
        const communityStatus =
          callbackUrl.searchParams.get("linkedin_community");
        const memberStatus = callbackUrl.searchParams.get("linkedin_member");

        if (communityStatus || memberStatus) {
          setLinkedInTab("pages");
        }

        if (callbackStatus === "connected") {
          setReportMessage("LinkedIn Ads account connected.");
        } else if (communityStatus === "connected") {
          setReportMessage("LinkedIn Pages connected.");
        } else if (memberStatus === "connected") {
          setReportMessage("LinkedIn Personal Profile connected.");
        } else if (
          callbackStatus === "error" ||
          communityStatus === "error" ||
          memberStatus === "error"
        ) {
          const reason = callbackUrl.searchParams.get("reason") || "";
          if (reason === "forbidden") {
            setErrorMessage(
              "You do not have permission to connect LinkedIn in this workspace."
            );
          } else if (
            reason === "oauth_not_configured" ||
            reason === "config_error"
          ) {
            setErrorMessage(
              "LinkedIn is not set up on this server yet. Please contact your administrator."
            );
          } else if (
            reason === "user_cancelled_authorize" ||
            reason === "access_denied"
          ) {
            setErrorMessage("LinkedIn authorization was cancelled.");
          } else {
            setErrorMessage(
              "Could not complete the LinkedIn connection. Please try again."
            );
          }
        }

        if (callbackStatus || communityStatus || memberStatus) {
          callbackUrl.searchParams.delete("linkedin");
          callbackUrl.searchParams.delete("linkedin_community");
          callbackUrl.searchParams.delete("linkedin_member");
          callbackUrl.searchParams.delete("reason");
          callbackUrl.searchParams.delete("detail");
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

  const handleDisconnectApp = async (appKey: "ads" | "community" | "member") => {
    const setBusy =
      appKey === "ads"
        ? setAdsDisconnectBusy
        : appKey === "community"
          ? setCommunityDisconnectBusy
          : setMemberDisconnectBusy;

    setBusy(true);
    setErrorMessage(null);
    setReportMessage(null);
    try {
      const response = await fetch(
        `/api/integrations/linkedin/disconnect?app=${appKey}`,
        { method: "POST" }
      );
      const data = (await response.json()) as ApiResult;
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not disconnect LinkedIn.");
      }
      if (appKey === "ads") {
        setSelectedAccount(null);
        setViewReportAccountId(null);
        setReportCache({});
      }
      setReportMessage(
        appKey === "ads"
          ? "LinkedIn Ads disconnected."
          : appKey === "community"
            ? "LinkedIn Pages disconnected."
            : "LinkedIn Personal Profile disconnected."
      );
      await loadStatus();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not disconnect LinkedIn."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExportReport = async (accountId: string) => {
    setReportAccountId(accountId);
    setErrorMessage(null);
    setReportMessage(null);
    try {
      const response = await fetch("/api/integrations/linkedin/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adAccountId: accountId, days }),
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

  const connectAction = getLinkedInConnectAction(
    Boolean(status?.connected),
    Boolean(status?.community?.connected)
  );

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)]">
      <header className="pb-6 border-b border-orange-100">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-3">
          <Share2 className="w-3 h-3" />
          LinkedIn Integration
        </span>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
          LinkedIn Pages &amp; Campaign Manager
        </h1>
        <p className="text-sm text-stone-500 mt-1 max-w-2xl">
          Publish company posts, sync matched CRM audiences, and track
          organization share statistics.
        </p>
      </header>

      {/* 3 LinkedIn Section Tabs */}
      <div className="pt-5 flex flex-wrap items-center gap-3 border-b border-orange-100 pb-4">
        {(
          [
            ["connections", "Connections"],
            ["ads", "Ads"],
            ["pages", "Pages & Posts"],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setLinkedInTab(tabId)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              linkedInTab === tabId
                ? "bg-[#EA580C] text-white shadow-[0_6px_16px_-6px_rgba(234,88,12,0.45)]"
                : "bg-[#FFFBF7] border border-orange-200 text-stone-600 hover:text-[#EA580C]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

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

      {loading && !status ? (
        <div className="flex items-center gap-2 py-8 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          Loading LinkedIn status...
        </div>
      ) : (
        <div className="pt-5 space-y-6">
          {/* TAB 1: CONNECTIONS */}
          {linkedInTab === "connections" && (
            <div className="space-y-4 text-xs">
              {connectAction.target !== "none" && connectAction.href && (
                <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#141210]">
                      Connect LinkedIn
                    </h2>
                    <p className="text-stone-500 mt-1">
                      {connectAction.target === "both"
                        ? "LinkedIn will ask for permission twice — once for LinkedIn Ads and once for LinkedIn Pages."
                        : connectAction.target === "ads"
                          ? "Connect LinkedIn Ads to manage ad accounts, audiences, and reporting."
                          : "Connect LinkedIn Pages to publish posts, manage comments, and view page analytics."}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={status?.permissions?.canConnect === false}
                    onClick={() => {
                      if (connectAction.href) {
                        window.location.href = connectAction.href;
                      }
                    }}
                    title={
                      status?.permissions?.canConnect === false
                        ? "Only workspace owners and admins can connect LinkedIn."
                        : undefined
                    }
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Connect LinkedIn
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#141210]">
                        LinkedIn Ads
                      </p>
                      <p className="text-stone-500 mt-0.5">
                        Status:{" "}
                        <strong
                          className={
                            status?.status === "needs_reconnect"
                              ? "text-amber-700"
                              : undefined
                          }
                        >
                          {status?.connected
                            ? "Connected"
                            : status?.status === "needs_reconnect"
                              ? "Reconnect Needed"
                              : "Not Connected"}
                        </strong>
                      </p>
                      {status?.connectedAt && (
                        <p className="text-[11px] text-stone-400 mt-0.5">
                          Connected{" "}
                          {new Date(status.connectedAt).toLocaleDateString()}
                          {status.connectedByUserId
                            ? ` by ${status.connectedByUserId}`
                            : ""}
                        </p>
                      )}
                    </div>
                    {status?.connected ? (
                      <button
                        type="button"
                        disabled={
                          adsDisconnectBusy ||
                          status?.permissions?.canDisconnect === false
                        }
                        onClick={() => void handleDisconnectApp("ads")}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-red-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {adsDisconnectBusy ? "Disconnecting..." : "Disconnect"}
                      </button>
                    ) : (
                      status?.status === "needs_reconnect" &&
                      status?.permissions?.canConnect !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            window.location.href = "/v1/auth/linkedin";
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 font-semibold text-amber-800 cursor-pointer"
                        >
                          Reconnect
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#141210]">
                        LinkedIn Pages
                      </p>
                      <p className="text-stone-500 mt-0.5">
                        Status:{" "}
                        <strong
                          className={
                            status?.community?.status === "needs_reconnect"
                              ? "text-amber-700"
                              : undefined
                          }
                        >
                          {status?.community?.connected
                            ? "Connected"
                            : status?.community?.status === "needs_reconnect"
                              ? "Reconnect Needed"
                              : "Not Connected"}
                        </strong>
                      </p>
                      {status?.community?.connectedAt && (
                        <p className="text-[11px] text-stone-400 mt-0.5">
                          Connected{" "}
                          {new Date(
                            status.community.connectedAt
                          ).toLocaleDateString()}
                          {status.community.connectedByUserId
                            ? ` by ${status.community.connectedByUserId}`
                            : ""}
                        </p>
                      )}
                    </div>
                    {status?.community?.connected ? (
                      <button
                        type="button"
                        disabled={
                          communityDisconnectBusy ||
                          status?.permissions?.canDisconnect === false
                        }
                        onClick={() => void handleDisconnectApp("community")}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-red-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {communityDisconnectBusy
                          ? "Disconnecting..."
                          : "Disconnect"}
                      </button>
                    ) : (
                      status?.community?.status === "needs_reconnect" &&
                      status?.permissions?.canConnect !== false && (
                        <button
                          type="button"
                          onClick={() => {
                            window.location.href = "/v1/auth/linkedin/community";
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 font-semibold text-amber-800 cursor-pointer"
                        >
                          Reconnect
                        </button>
                      )
                    )}
                  </div>
                  {status?.community?.connected &&
                    !status.community.hasRefreshToken && (
                      <p className="text-[11px] text-amber-800">
                        No refresh token issued — reconnect before{" "}
                        {status.community.accessTokenExpiresAt
                          ? new Date(
                              status.community.accessTokenExpiresAt
                            ).toLocaleDateString()
                          : "expiry"}
                        .
                      </p>
                    )}
                </div>
              </div>

              {status?.memberEnabled && (
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#141210]">
                        Personal Profile Posting
                      </p>
                      <p className="text-stone-500 mt-0.5">
                        Status:{" "}
                        <strong
                          className={
                            status?.member?.status === "needs_reconnect"
                              ? "text-amber-700"
                              : undefined
                          }
                        >
                          {status?.member?.connected
                            ? "Connected"
                            : status?.member?.status === "needs_reconnect"
                              ? "Reconnect Needed"
                              : "Not Connected"}
                        </strong>
                      </p>
                      {status?.member?.connectedAt && (
                        <p className="text-[11px] text-stone-400 mt-0.5">
                          Connected{" "}
                          {new Date(
                            status.member.connectedAt
                          ).toLocaleDateString()}
                          {status.member.connectedByUserId
                            ? ` by ${status.member.connectedByUserId}`
                            : ""}
                        </p>
                      )}
                    </div>
                    {status?.member?.connected ? (
                      <button
                        type="button"
                        disabled={
                          memberDisconnectBusy ||
                          status?.permissions?.canDisconnect === false
                        }
                        onClick={() => void handleDisconnectApp("member")}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-red-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {memberDisconnectBusy
                          ? "Disconnecting..."
                          : "Disconnect"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={status?.permissions?.canConnect === false}
                        onClick={() => {
                          window.location.href = "/v1/auth/linkedin/member";
                        }}
                        className="px-4 py-1.5 rounded-lg bg-white border border-orange-300 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {status?.member?.status === "needs_reconnect"
                          ? "Reconnect Personal Profile"
                          : "Connect Personal Profile"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="flex items-center gap-2 text-xs text-stone-500">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                Report destination:{" "}
                <strong className="text-[#EA580C]">
                  {status?.storageConnected
                    ? `Connected (${status.storageProvider})`
                    : "Not connected"}
                </strong>
                . Access tokens are encrypted at rest.
              </p>
            </div>
          )}

          {/* TAB 2: ADS */}
          {linkedInTab === "ads" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-[#141210]">
                  Discovered Ad Accounts ({status?.adAccounts.length ?? 0})
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-stone-500">Report window:</span>
                  {([7, 30, 90] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setDays(option)}
                      className={`px-3 py-1 rounded-lg border font-medium cursor-pointer ${
                        days === option
                          ? "bg-[#EA580C] text-white border-[#EA580C]"
                          : "bg-white text-stone-600 border-orange-200"
                      }`}
                    >
                      {option}d
                    </button>
                  ))}
                </div>
              </div>

              {!status?.adAccounts.length ? (
                <div className="rounded-xl border border-orange-100 bg-[#FFFBF7] p-6 text-sm text-stone-500">
                  {status?.connected
                    ? "No LinkedIn Ad Accounts were returned for this connection."
                    : "Connect LinkedIn in the Connections tab to discover Ad Accounts, build Matched Audiences, and export reports."}
                </div>
              ) : (
                <div className="space-y-4">
                  {status.adAccounts.map((account) => (
                    <article
                      key={account.accountId}
                      className="rounded-xl border border-orange-100 bg-[#FFFBF7] p-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-[#141210]">
                              {account.name}
                            </h3>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-[11px] font-medium text-[#EA580C]">
                              {account.status}
                            </span>
                            <span className="text-xs text-stone-500">
                              {account.currency}
                            </span>
                          </div>
                          <p className="text-xs text-stone-500 mt-0.5">
                            Account ID: {account.accountId}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={status?.permissions?.canManageAudiences === false}
                            onClick={() =>
                              setSelectedAccount((current) =>
                                current?.accountId === account.accountId
                                  ? null
                                  : account
                              )
                            }
                            title={
                              status?.permissions?.canManageAudiences === false
                                ? "Only workspace owners and admins can manage audiences."
                                : undefined
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Users className="w-3.5 h-3.5" />
                            Build Audience
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setViewReportAccountId((current) =>
                                current === account.accountId
                                  ? null
                                  : account.accountId
                              )
                            }
                            disabled={
                              status?.permissions?.canViewAnalytics === false ||
                              !status.grantedScopes.includes("r_ads_reporting")
                            }
                            title={
                              status?.permissions?.canViewAnalytics === false
                                ? "You don't have permission to view reports"
                                : undefined
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-[#141210] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#EA580C]" />
                            {viewReportAccountId === account.accountId
                              ? "Hide report"
                              : "View report"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleExportReport(account.accountId)
                            }
                            disabled={
                              reportAccountId === account.accountId ||
                              !status.grantedScopes.includes("r_ads_reporting")
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-[#141210] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {reportAccountId === account.accountId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BarChart3 className="w-3.5 h-3.5 text-[#EA580C]" />
                            )}
                            Export Report to Storage
                          </button>
                        </div>
                      </div>
                      {!status.grantedScopes.includes("r_ads_reporting") && (
                        <p className="text-xs text-stone-500 mt-2">
                          Reporting export is unavailable for this connection.
                          Please reconnect LinkedIn with reporting access.
                        </p>
                      )}
                      {viewReportAccountId === account.accountId && (
                        <LinkedInAdReportPanel
                          accountId={account.accountId}
                          accountName={account.name}
                          accountCurrency={account.currency}
                          days={days}
                          cachedReport={
                            reportCache[`${account.accountId}:${days}`]
                          }
                          onCacheReport={handleCacheReport}
                          onClose={() => setViewReportAccountId(null)}
                        />
                      )}
                      {selectedAccount?.accountId === account.accountId && (
                        <div className="mt-4">
                          <LinkedInAudienceBuilder
                            account={account}
                            onClose={() => setSelectedAccount(null)}
                          />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PAGES & POSTS */}
          {linkedInTab === "pages" && (
            <LinkedInCommunityPanel
              community={status?.community ?? null}
              member={status?.member ?? null}
              memberEnabled={Boolean(status?.memberEnabled)}
              devMode={Boolean(status?.devMode)}
              canPublish={status?.permissions?.canPublish ?? true}
              canComment={status?.permissions?.canComment ?? true}
              canConnect={status?.permissions?.canConnect ?? true}
              onRefreshStatus={loadStatus}
              onGoToConnections={() => setLinkedInTab("connections")}
            />
          )}
        </div>
      )}
    </section>
  );
}
