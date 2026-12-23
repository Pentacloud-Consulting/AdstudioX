"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  CheckCircle2,
  Layers,
  Loader2,
  Share2,
  TrendingUp,
} from "lucide-react";
import SideBar, {
  DASHBOARD_NAV_LABELS,
  DashboardNavId,
} from "@/Frontend/DashBoard/Components/Side Bar";
import TopBar from "@/Frontend/DashBoard/Components/Top Bar";
import { AWSPage } from "@/Frontend/DashBoard/Storage/AWS";
import { GCPPage } from "@/Frontend/DashBoard/Storage/GCP";
import { GoogleDrivePage } from "@/Frontend/DashBoard/Storage/Google Drive";
import { MongoDBPage } from "@/Frontend/DashBoard/Storage/MongoDB";
import MetaIntegrationHub from "@/Frontend/Social Media/Meta/MetaIntegrationHub";
import LinkedInAdsIntegration from "@/Frontend/Social Media/LinkedIn/LinkedInAdsIntegration";
import ChannelTabBar, {
  type ActiveChannelFilter,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";
import {
  AllCampaignsPage,
  CampaignCalendarPage,
} from "@/Frontend/DashBoard/Campaigns";
import { AssetsPage, TemplatesPage } from "@/Frontend/DashBoard/Creative Studio";
import {
  CampaignAddDataPage,
  CrmAudienceBuilderPage,
} from "@/Frontend/DashBoard/CRM";
import { NotificationsPage } from "@/Frontend/DashBoard/Notifications";
import {
  CHANNEL_META,
  CampaignsSection,
  ChannelActivityChart,
  ChannelTabs,
  ConnectedChannelsSummary,
  DashboardHeader,
  KpiCards,
  LinkedInAdAccounts,
  LinkedInReport,
  PostsSection,
  ReachByPlatform,
  RecentActivity,
  StorageDeliverySection,
  CrossChannelReportsCard,
  formatCompactNumber,
  useDashboardData,
  useLinkedInStatus,
  useMetaStatus,
  useStorageSummary,
  type ChannelBreakdownItem,
  type DaysRange,
  type KpiCardItem,
  type SessionUser,
} from "./Section";

export default function OverAll() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const urlTab = searchParams.get("tab") as DashboardNavId | null;
  const initialTab: DashboardNavId =
    urlTab && urlTab in DASHBOARD_NAV_LABELS && urlTab !== "publisher"
      ? urlTab
      : "dashboard";
  const [activeNav, setActiveNav] = useState<DashboardNavId>(initialTab);
  const [trackedUrlTab, setTrackedUrlTab] = useState<DashboardNavId | null>(
    urlTab
  );
  if (urlTab !== trackedUrlTab) {
    setTrackedUrlTab(urlTab);
    if (urlTab && urlTab in DASHBOARD_NAV_LABELS && urlTab !== "publisher") {
      setActiveNav(urlTab);
    }
  }

  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedChannel, setSelectedChannel] =
    useState<ActiveChannelFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [days, setDays] = useState<DaysRange>(30);
  const [connectedMap, setConnectedMap] = useState<Record<string, boolean>>({
    fb: true,
    instagram: true,
  });

  // Verify admin session on load; redirect to /login if unauthenticated
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then(async (res) => {
        if (!res.ok) {
          if (active) router.replace("/login");
          return;
        }
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: SessionUser;
        };
        if (active) {
          if (data.authenticated && data.user) {
            setUser(data.user);
            setCheckingAuth(false);
          } else {
            router.replace("/login");
          }
        }
      })
      .catch(() => {
        if (active) router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  const authed = !checkingAuth && Boolean(user);
  const { metaState, handleMetaConnectionChange } = useMetaStatus(authed);
  const { linkedInState, loading: loadingLinkedIn } = useLinkedInStatus(authed);
  const {
    overviewData,
    loading: loadingOverview,
    error: overviewError,
    reload: reloadOverview,
  } = useDashboardData(authed && activeNav === "dashboard", days);
  const {
    summary: storageSummary,
    loading: loadingStorageSummary,
    error: storageSummaryError,
    reload: reloadStorageSummary,
  } = useStorageSummary(authed && activeNav === "dashboard", days);
  const [exportingLinkedIn, setExportingLinkedIn] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const handleExportLinkedInReport = async () => {
    setExportingLinkedIn(true);
    setExportFeedback(null);
    try {
      const res = await fetch("/api/reporting/unified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days, exportToStorage: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        storageWrite?: { status?: string };
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Export failed.");
      }
      setExportFeedback("LinkedIn report exported to your BYOS storage.");
      void reloadStorageSummary();
    } catch (err) {
      setExportFeedback(
        err instanceof Error ? err.message : "Could not export report."
      );
    } finally {
      setExportingLinkedIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const report = overviewData.report;
  const fbMetrics = report?.channels.facebook;
  const igMetrics = report?.channels.instagram;
  const liMetrics = report?.channels.linkedin;

  const kpiCards = useMemo<KpiCardItem[]>(() => {
    const selectedMetrics =
      selectedChannel === "facebook"
        ? fbMetrics
        : selectedChannel === "instagram"
        ? igMetrics
        : selectedChannel === "linkedin"
        ? liMetrics
        : null;

    const totalReachOrViews = selectedMetrics
      ? selectedMetrics.reach || selectedMetrics.impressionsOrViews
      : (report?.totals.reach ?? 0) || (report?.totals.impressionsOrViews ?? 0);

    const totalEngagement = selectedMetrics
      ? selectedMetrics.engagement
      : report?.totals.engagement ?? 0;

    const totalFollowers = selectedMetrics
      ? selectedMetrics.followers
      : report?.totals.followers ?? 0;

    const fbAccountCount = fbMetrics?.accountCount ?? 0;
    const igAccountCount = igMetrics?.accountCount ?? 0;
    const liAccountCount =
      liMetrics?.accountCount ??
      linkedInState.adAccounts.length + linkedInState.pages.length;

    const connectedAccountsCount =
      selectedChannel === "facebook"
        ? fbAccountCount
        : selectedChannel === "instagram"
        ? igAccountCount
        : selectedChannel === "linkedin"
        ? liAccountCount
        : fbAccountCount + igAccountCount + liAccountCount;

    const activeChannelCampaigns = overviewData.campaigns.filter((c) =>
      selectedChannel === "all" ? true : c.channel === selectedChannel
    );
    const activeCampaignsCount = activeChannelCampaigns.filter(
      (c) => c.status === "active"
    ).length;

    return [
      {
        label:
          selectedChannel === "all"
            ? "Total Reach & Views"
            : `${
                selectedChannel === "facebook"
                  ? "Facebook"
                  : selectedChannel === "instagram"
                  ? "Instagram"
                  : "LinkedIn"
              } Reach`,
        value: formatCompactNumber(totalReachOrViews),
        subLabel: `${formatCompactNumber(totalFollowers)} followers`,
        barsFilled: totalReachOrViews > 0 ? 12 : 2,
        icon: Activity,
      },
      {
        label: "Published & Scheduled",
        value: String(
          overviewData.publishedCount + overviewData.scheduledCount
        ),
        subLabel: `${overviewData.publishedCount} published · ${overviewData.scheduledCount} scheduled`,
        barsFilled:
          overviewData.publishedCount + overviewData.scheduledCount > 0
            ? 10
            : 2,
        icon: CheckCircle2,
      },
      {
        label: "Connected Accounts",
        value: String(connectedAccountsCount),
        subLabel:
          connectedAccountsCount > 0 ? "Live API synced" : "Connect a channel",
        barsFilled: Math.min(16, connectedAccountsCount * 4),
        icon: Layers,
      },
      {
        label: "Engagement & Campaigns",
        value: formatCompactNumber(totalEngagement),
        subLabel: `${activeCampaignsCount} active · ${activeChannelCampaigns.length} total campaigns`,
        barsFilled:
          totalEngagement > 0 || activeChannelCampaigns.length > 0 ? 11 : 2,
        icon: TrendingUp,
      },
    ];
  }, [
    selectedChannel,
    fbMetrics,
    igMetrics,
    liMetrics,
    report,
    linkedInState.adAccounts.length,
    linkedInState.pages.length,
    overviewData.campaigns,
    overviewData.publishedCount,
    overviewData.scheduledCount,
  ]);

  const { channelBreakdown, filteredBreakdown, breakdownTotal } = useMemo(() => {
    const liAccountNames =
      liMetrics?.accountNames && liMetrics.accountNames.length > 0
        ? liMetrics.accountNames
        : [
            ...linkedInState.adAccounts.map((a) => a.name),
            ...linkedInState.pages.map((p) => p.name),
          ];

    const rawBreakdown = [
      {
        key: "facebook" as const,
        name: "Facebook",
        raw: (fbMetrics?.reach ?? 0) || (fbMetrics?.impressionsOrViews ?? 0),
        color: "#1877F2",
        connected: Boolean(
          fbMetrics?.connected && (fbMetrics?.accountNames?.length ?? 0) > 0
        ),
        accounts: fbMetrics?.accountNames ?? [],
        views: fbMetrics?.impressionsOrViews ?? 0,
        engagement: fbMetrics?.engagement ?? 0,
        followers: fbMetrics?.followers ?? 0,
        campaigns: overviewData.campaigns.filter(
          (c) => c.channel === "facebook"
        ).length,
        navId: "fb" as DashboardNavId,
      },
      {
        key: "instagram" as const,
        name: "Instagram",
        raw: (igMetrics?.reach ?? 0) || (igMetrics?.impressionsOrViews ?? 0),
        color: "#E1306C",
        connected: Boolean(
          igMetrics?.connected && (igMetrics?.accountNames?.length ?? 0) > 0
        ),
        accounts: igMetrics?.accountNames ?? [],
        views: igMetrics?.impressionsOrViews ?? 0,
        engagement: igMetrics?.engagement ?? 0,
        followers: igMetrics?.followers ?? 0,
        campaigns: overviewData.campaigns.filter(
          (c) => c.channel === "instagram"
        ).length,
        navId: "instagram" as DashboardNavId,
      },
      {
        key: "linkedin" as const,
        name: "LinkedIn",
        raw: (liMetrics?.reach ?? 0) || (liMetrics?.impressionsOrViews ?? 0),
        color: "#0A66C2",
        connected: Boolean(linkedInState.connected && liAccountNames.length > 0),
        accounts: liAccountNames,
        views: liMetrics?.impressionsOrViews ?? 0,
        engagement: liMetrics?.engagement ?? 0,
        followers: liMetrics?.followers ?? 0,
        campaigns: overviewData.campaigns.filter(
          (c) => c.channel === "linkedin"
        ).length,
        navId: "linkedin" as DashboardNavId,
      },
    ];

    const total = rawBreakdown.reduce((sum, item) => sum + item.raw, 0);
    const breakdown: ChannelBreakdownItem[] = rawBreakdown.map((item) => ({
      ...item,
      count: formatCompactNumber(item.raw),
      pct: total > 0 ? Math.round((item.raw / total) * 100) : 0,
    }));

    const filtered = breakdown.filter((c) => {
      const matchesSearch = c.name
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      if (!matchesSearch) return false;
      if (selectedChannel === "all") return true;
      return c.key === selectedChannel;
    });

    return {
      channelBreakdown: breakdown,
      filteredBreakdown: filtered,
      breakdownTotal: total,
    };
  }, [
    fbMetrics,
    igMetrics,
    liMetrics,
    linkedInState.connected,
    linkedInState.adAccounts,
    linkedInState.pages,
    overviewData.campaigns,
    searchQuery,
    selectedChannel,
  ]);

  const linkedInDailySeries =
    (selectedChannel === "linkedin" || selectedChannel === "all") &&
    report?.linkedInDaily &&
    report.linkedInDaily.length > 0
      ? report.linkedInDaily.slice(-14).map((d) => ({
          date: d.date.slice(5),
          views: d.impressions,
          engaged: d.clicks,
        }))
      : null;

  const activitySeries =
    linkedInDailySeries ??
    filteredBreakdown.map((ch) => ({
      date: ch.name,
      views: ch.views || ch.raw,
      engaged: ch.engagement,
    }));

  if (checkingAuth || !user) {
    return (
      <div className="min-h-screen w-full bg-[#FFFDF9] flex flex-col items-center justify-center gap-3 font-sans text-[#141210]">
        <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin" />
        <span className="text-xs font-medium text-stone-500">
          Loading adstudioX workspace...
        </span>
      </div>
    );
  }

  const isMetaView =
    activeNav === "meta" || activeNav === "fb" || activeNav === "instagram";
  const isChannelView = isMetaView || activeNav in CHANNEL_META;

  return (
    <div className="min-h-screen w-full bg-[#FFFDF9] text-[#141210] font-sans flex">
      <SideBar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        userEmail={user.email}
        metaConnected={metaState.metaConnected}
        facebookConnected={metaState.facebookConnected}
        instagramConnected={metaState.instagramConnected}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          breadcrumb={DASHBOARD_NAV_LABELS[activeNav]}
          onOpenMobileMenu={() => setMobileOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          userName={user.name}
          userEmail={user.email}
          onLogout={handleLogout}
          onOpenNotifications={() => setActiveNav("notifications")}
        />

        <main className="flex-1 p-5 lg:p-7 max-w-[1440px] w-full mx-auto space-y-6">
          {activeNav === "dashboard" && (
            <div className="space-y-6">
              <DashboardHeader
                userName={user.name}
                days={days}
                onCycleDays={() =>
                  setDays((prev) => (prev === 7 ? 30 : prev === 30 ? 90 : 7))
                }
                onConnectChannel={() => setActiveNav("meta")}
              />

              <ChannelTabs
                value={selectedChannel}
                onChange={setSelectedChannel}
                connected={{
                  facebook: metaState.facebookConnected,
                  instagram: metaState.instagramConnected,
                  linkedin: linkedInState.connected,
                }}
                onOpenIntegration={setActiveNav}
              />

              <KpiCards
                cards={kpiCards}
                loading={loadingOverview}
                error={overviewError}
                onRetry={() => void reloadOverview()}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <ChannelActivityChart
                  series={activitySeries}
                  isDailyLinkedIn={Boolean(linkedInDailySeries)}
                  days={days}
                  loading={loadingOverview}
                  error={overviewError}
                />
                <ReachByPlatform
                  channelBreakdown={channelBreakdown}
                  filteredBreakdown={filteredBreakdown}
                  breakdownTotal={breakdownTotal}
                  loading={loadingOverview}
                  error={overviewError}
                />
              </div>

              <ConnectedChannelsSummary
                channels={filteredBreakdown}
                loading={loadingOverview}
                error={overviewError}
                onManageCampaigns={() => setActiveNav("campaigns")}
                onOpenChannel={setActiveNav}
                storageConnected={Boolean(
                  storageSummary?.connected || linkedInState.storageConnected
                )}
                exportingLinkedIn={exportingLinkedIn}
                exportFeedback={exportFeedback}
                onExportLinkedInReport={() => void handleExportLinkedInReport()}
              />

              <StorageDeliverySection
                summary={storageSummary}
                days={days}
                loading={loadingStorageSummary}
                error={storageSummaryError}
                onRetry={() => void reloadStorageSummary()}
                onOpenStorage={() => setActiveNav("mongodb")}
              />

              <CrossChannelReportsCard days={days} />

              <PostsSection
                selectedChannel={selectedChannel}
                publishedBatches={overviewData.publishedBatches}
                scheduledPosts={overviewData.scheduledPosts}
                loading={loadingOverview}
                error={overviewError}
                onRetry={() => void reloadOverview()}
                onOpenPublisher={() => router.push("/publisher")}
              />

              <CampaignsSection
                selectedChannel={selectedChannel}
                campaigns={overviewData.campaigns}
                channelReachByPlatform={{
                  facebook:
                    (fbMetrics?.reach ?? 0) ||
                    (fbMetrics?.impressionsOrViews ?? 0),
                  instagram:
                    (igMetrics?.reach ?? 0) ||
                    (igMetrics?.impressionsOrViews ?? 0),
                  linkedin:
                    (liMetrics?.reach ?? 0) ||
                    (liMetrics?.impressionsOrViews ?? 0),
                }}
                channelEngagementByPlatform={{
                  facebook: fbMetrics?.engagement ?? 0,
                  instagram: igMetrics?.engagement ?? 0,
                  linkedin: liMetrics?.engagement ?? 0,
                }}
                loading={loadingOverview}
                error={overviewError}
                onRetry={() => void reloadOverview()}
                onManageCampaigns={() => setActiveNav("campaigns")}
              />

              <RecentActivity
                events={storageSummary?.activity ?? []}
                loading={loadingStorageSummary}
                error={storageSummaryError}
                onRetry={() => void reloadStorageSummary()}
              />

              {selectedChannel === "linkedin" && (
                <>
                  <LinkedInAdAccounts
                    accounts={linkedInState.adAccounts}
                    loading={loadingLinkedIn}
                    onOpenIntegration={() => setActiveNav("linkedin")}
                  />
                  <LinkedInReport
                    days={days}
                    daily={report?.linkedInDaily ?? []}
                    impressions={liMetrics?.impressionsOrViews ?? 0}
                    clicks={liMetrics?.clicks ?? 0}
                    spend={liMetrics?.spend ?? 0}
                    currency={liMetrics?.currency ?? null}
                    loading={loadingOverview}
                    error={overviewError}
                  />
                </>
              )}
            </div>
          )}

          {isChannelView && (
            <div className="space-y-6">
              {isMetaView ? (
                <MetaIntegrationHub
                  activeSubTab={
                    activeNav === "fb" || activeNav === "instagram"
                      ? activeNav
                      : "meta"
                  }
                  onChangeSubTab={(tab) => setActiveNav(tab)}
                  onMetaConnectionChange={handleMetaConnectionChange}
                />
              ) : activeNav === "linkedin" ? (
                <LinkedInAdsIntegration />
              ) : (
                <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-orange-100">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-3">
                        <Share2 className="w-3 h-3" />
                        <span>{CHANNEL_META[activeNav].apiNote}</span>
                      </span>
                      <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
                        {CHANNEL_META[activeNav].title}
                      </h1>
                      <p className="text-sm text-stone-500 mt-1 max-w-2xl">
                        {CHANNEL_META[activeNav].description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setConnectedMap((prev) => ({
                          ...prev,
                          [activeNav]: !prev[activeNav],
                        }))
                      }
                      className={`px-5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                        connectedMap[activeNav]
                          ? "bg-[#FFF9F4] border border-orange-300 text-[#EA580C]"
                          : "bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)]"
                      }`}
                    >
                      {connectedMap[activeNav]
                        ? "Connected · Disconnect"
                        : "Connect Account"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-xs">
                    <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                      <span className="text-stone-500 block mb-1">
                        Sync Status
                      </span>
                      <strong className="text-sm text-[#141210]">
                        {connectedMap[activeNav]
                          ? "Active OAuth Session"
                          : "Not Connected"}
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                      <span className="text-stone-500 block mb-1">
                        Data Storage
                      </span>
                      <strong className="text-sm text-[#EA580C]">
                        BYOS Direct Write
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                      <span className="text-stone-500 block mb-1">
                        Zero Retention
                      </span>
                      <strong className="text-sm text-[#141210]">
                        PII Hashed In Memory
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeNav === "mongodb" && (
            <MongoDBPage onBack={() => setActiveNav("dashboard")} />
          )}

          {activeNav === "aws" && (
            <AWSPage onBack={() => setActiveNav("dashboard")} />
          )}

          {activeNav === "gcp" && (
            <GCPPage onBack={() => setActiveNav("dashboard")} />
          )}

          {activeNav === "google-drive" && (
            <GoogleDrivePage onBack={() => setActiveNav("dashboard")} />
          )}

          {activeNav === "campaigns" && (
            <AllCampaignsPage
              connected={{
                facebook: metaState.facebookConnected,
                instagram: metaState.instagramConnected,
                linkedin: linkedInState.connected,
              }}
              onOpenIntegration={(ch) => setActiveNav(ch)}
              onOpenStorage={() => setActiveNav("mongodb")}
            />
          )}

          {activeNav === "calendar" && (
            <CampaignCalendarPage
              connected={{
                facebook: metaState.facebookConnected,
                instagram: metaState.instagramConnected,
                linkedin: linkedInState.connected,
              }}
              onOpenPublisher={() => router.push("/publisher")}
            />
          )}

          {activeNav === "assets" && <AssetsPage />}

          {activeNav === "templates" && (
            <TemplatesPage
              connected={{
                facebook: metaState.facebookConnected,
                instagram: metaState.instagramConnected,
                linkedin: linkedInState.connected,
              }}
            />
          )}

          {activeNav === "audiences" && (
            <CrmAudienceBuilderPage
              onOpenLinkedInBuilder={() => setActiveNav("linkedin")}
            />
          )}

          {activeNav === "audience-upload" && (
            <CampaignAddDataPage
              onOpenAudienceBuilder={() => setActiveNav("audiences")}
              onOpenIntegration={(ch) => setActiveNav(ch)}
            />
          )}

          {activeNav === "notifications" && <NotificationsPage />}

          {(activeNav === "channels" ||
            activeNav === "sentiment" ||
            activeNav === "settings") && (
            <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
                    {DASHBOARD_NAV_LABELS[activeNav][0]}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
                    {DASHBOARD_NAV_LABELS[activeNav][1]}
                  </h1>
                  <p className="text-sm text-stone-500 mt-1">
                    {activeNav === "channels" &&
                      "Overview of all connected social and ad accounts in this workspace."}
                    {activeNav === "sentiment" &&
                      "Inspect live comments, direct messages, and sentiment classifications."}
                    {activeNav === "settings" &&
                      "Configure workspace preferences, BYOS storage defaults, and connected accounts."}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeNav === "sentiment" && (
                    <button
                      type="button"
                      onClick={() => router.push("/inbox")}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer"
                    >
                      Open Sentiment Inbox
                    </button>
                  )}
                  {(activeNav === "channels" || activeNav === "settings") && (
                    <button
                      type="button"
                      onClick={() => setActiveNav("meta")}
                      className="px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 cursor-pointer"
                    >
                      Manage Integrations
                    </button>
                  )}
                  {activeNav === "settings" && (
                    <button
                      type="button"
                      onClick={() => setActiveNav("mongodb")}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer"
                    >
                      BYOS Storage Connectors
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-1">
                <ChannelTabBar
                  value={selectedChannel}
                  onChange={setSelectedChannel}
                  connected={{
                    facebook: metaState.facebookConnected,
                    instagram: metaState.instagramConnected,
                    linkedin: linkedInState.connected,
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">
                    Meta Integration
                  </span>
                  <strong className="text-sm text-[#141210]">
                    {metaState.metaConnected ? "Connected" : "Not Connected"}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">
                    Facebook &amp; Instagram
                  </span>
                  <strong className="text-sm text-[#141210]">
                    {metaState.facebookConnected ? "FB Active" : "FB Off"} ·{" "}
                    {metaState.instagramConnected ? "IG Active" : "IG Off"}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">
                    Data Retention
                  </span>
                  <strong className="text-sm text-[#EA580C]">
                    Zero-Retention BYOS
                  </strong>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
