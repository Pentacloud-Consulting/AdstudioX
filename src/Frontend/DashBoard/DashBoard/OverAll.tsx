"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Database,
  Layers,
  Loader2,
  Plus,
  Share2,
  ShieldCheck,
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
import MetaIntegrationHub from "@/Frontend/DashBoard/Components/MetaIntegrationHub";
import LinkedInAdsIntegration from "@/Frontend/DashBoard/Components/LinkedInAdsIntegration";
import ChannelTabBar, {
  type ActiveChannelFilter,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";
import { AllCampaignsPage } from "@/Frontend/DashBoard/Campaigns/All Campaigns";
import { CampaignCalendarPage } from "@/Frontend/DashBoard/Campaigns/Campaign Calender";
import { AssetsPage, TemplatesPage } from "@/Frontend/Creative Studio";
import type { UnifiedReportingSummary } from "@/Backend/Reporting/unified-reporting.service";

interface SessionUser {
  email: string;
  name: string;
  role: string;
  company: string;
}

interface OverviewCampaign {
  id: string;
  name: string;
  channel: "facebook" | "instagram" | "linkedin";
  status: string;
}

interface OverviewState {
  report: UnifiedReportingSummary | null;
  campaigns: OverviewCampaign[];
  publishedCount: number;
  scheduledCount: number;
}

function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(value));
}

const CHANNEL_META: Record<
  string,
  { title: string; apiNote: string; description: string }
> = {
  fb: {
    title: "Facebook Pages & Ads",
    apiNote: "Meta Graph API v27.0",
    description:
      "Manage page publishing, reels distribution, live comment sentiment, and custom audience sync.",
  },
  instagram: {
    title: "Instagram Business",
    apiNote: "Instagram Graph API v27.0",
    description:
      "Schedule carousel drops and Reels, pull viewer retention insights, and monitor post comments.",
  },
  linkedin: {
    title: "LinkedIn Campaign Manager",
    apiNote: "LinkedIn Advertising API",
    description:
      "Manage advertising accounts, build Matched Audiences, and export campaign analytics.",
  },
  tiktok: {
    title: "TikTok Creator & Business",
    apiNote: "TikTok Content Posting API",
    description:
      "Coordinate creator video drops and pull short-form hook and watch-through retention.",
  },
  snapchat: {
    title: "Snapchat Public Profile & Ads",
    apiNote: "Snap Marketing API",
    description:
      "Sync vertical story creatives and monitor audience engagement metrics across feeds.",
  },
  "google-ads": {
    title: "Google Ads & YouTube",
    apiNote: "Google Ads API",
    description:
      "Track paid search, YouTube Shorts campaigns, and consolidated ROAS attribution.",
  },
};

const STORAGE_META: Record<
  string,
  { title: string; fields: string[]; hint: string }
> = {
  "google-drive": {
    title: "Google Drive Connector",
    fields: ["Shared Drive Folder ID", "Workspace Account"],
    hint: "Organizes exported reels, thumbnails, and PDF campaign reports directly in your Drive.",
  },
};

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
  const [metaState, setMetaState] = useState({
    metaConnected: false,
    facebookConnected: false,
    instagramConnected: false,
  });
  const [linkedInConnected, setLinkedInConnected] = useState(false);
  const [selectedChannel, setSelectedChannel] =
    useState<ActiveChannelFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number>(0);
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [overviewData, setOverviewData] = useState<OverviewState>({
    report: null,
    campaigns: [],
    publishedCount: 0,
    scheduledCount: 0,
  });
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

  // Keep sidebar Meta sub-tabs synced with workspace Meta connection status
  useEffect(() => {
    if (checkingAuth || !user) return;
    let active = true;
    const syncMetaStatus = () => {
      fetch("/api/integrations/meta/status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              metaConnected?: boolean;
              facebookCount?: number;
              instagramCount?: number;
            } | null
          ) => {
            if (active && data) {
              const isMeta = Boolean(data.metaConnected);
              setMetaState({
                metaConnected: isMeta,
                facebookConnected: isMeta && (data.facebookCount ?? 0) > 0,
                instagramConnected: isMeta && (data.instagramCount ?? 0) > 0,
              });
            }
          }
        )
        .catch(() => {});

      fetch("/api/integrations/linkedin/status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              connected?: boolean;
              community?: { connected?: boolean };
            } | null
          ) => {
            if (active && data) {
              setLinkedInConnected(
                Boolean(data.connected || data.community?.connected)
              );
            }
          }
        )
        .catch(() => {});
    };
    syncMetaStatus();
    window.addEventListener("adstudiox:meta-status-changed", syncMetaStatus);
    return () => {
      active = false;
      window.removeEventListener("adstudiox:meta-status-changed", syncMetaStatus);
    };
  }, [checkingAuth, user]);

  // Fetch real cross-platform reporting, campaigns, published & scheduled counts for Dashboard Overview
  useEffect(() => {
    if (checkingAuth || !user || activeNav !== "dashboard") return;
    let active = true;
    setLoadingOverview(true);

    Promise.all([
      fetch(`/api/reporting/unified?days=${days}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/campaigns", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/publisher/history", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/publisher/scheduled", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([reportRes, campaignsRes, historyRes, scheduledRes]) => {
        if (!active) return;
        const report =
          reportRes && typeof reportRes === "object" && "report" in reportRes
            ? (reportRes.report as UnifiedReportingSummary)
            : null;
        const campaigns = Array.isArray(campaignsRes?.campaigns)
          ? (campaignsRes.campaigns as OverviewCampaign[])
          : [];
        const batches = Array.isArray(historyRes?.batches) ? historyRes.batches : [];
        const scheduled = Array.isArray(scheduledRes?.scheduled)
          ? scheduledRes.scheduled
          : [];

        setOverviewData({
          report,
          campaigns,
          publishedCount: batches.length,
          scheduledCount: scheduled.length,
        });
      })
      .finally(() => {
        if (active) setLoadingOverview(false);
      });

    return () => {
      active = false;
    };
  }, [checkingAuth, user, activeNav, days]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const handleMetaConnectionChange = useCallback((connected: boolean) => {
    setMetaState((prev) => {
      const nextFb = connected ? prev.facebookConnected : false;
      const nextIg = connected ? prev.instagramConnected : false;
      if (
        prev.metaConnected === connected &&
        prev.facebookConnected === nextFb &&
        prev.instagramConnected === nextIg
      ) {
        return prev;
      }
      return {
        ...prev,
        metaConnected: connected,
        facebookConnected: nextFb,
        instagramConnected: nextIg,
      };
    });
  }, []);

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

  const report = overviewData.report;
  const fbMetrics = report?.channels.facebook;
  const igMetrics = report?.channels.instagram;
  const liMetrics = report?.channels.linkedin;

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

  const connectedAccountsCount = selectedMetrics
    ? selectedMetrics.accountCount
    : (fbMetrics?.accountCount ?? 0) +
      (igMetrics?.accountCount ?? 0) +
      (liMetrics?.accountCount ?? 0);

  const activeChannelCampaigns = overviewData.campaigns.filter((c) =>
    selectedChannel === "all" ? true : c.channel === selectedChannel
  );
  const activeCampaignsCount = activeChannelCampaigns.filter(
    (c) => c.status === "active"
  ).length;

  const kpiCards = [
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
      value: loadingOverview ? "..." : formatCompactNumber(totalReachOrViews),
      subLabel: `${formatCompactNumber(totalFollowers)} followers`,
      barsFilled: totalReachOrViews > 0 ? 12 : 2,
      icon: Activity,
    },
    {
      label: "Published & Scheduled",
      value: loadingOverview
        ? "..."
        : String(overviewData.publishedCount + overviewData.scheduledCount),
      subLabel: `${overviewData.publishedCount} published · ${overviewData.scheduledCount} scheduled`,
      barsFilled:
        overviewData.publishedCount + overviewData.scheduledCount > 0 ? 10 : 2,
      icon: CheckCircle2,
    },
    {
      label: "Connected Accounts",
      value: loadingOverview ? "..." : String(connectedAccountsCount),
      subLabel:
        connectedAccountsCount > 0 ? "Live API synced" : "Connect a channel",
      barsFilled: Math.min(16, connectedAccountsCount * 4),
      icon: Layers,
    },
    {
      label: "Engagement & Campaigns",
      value: loadingOverview ? "..." : formatCompactNumber(totalEngagement),
      subLabel: `${activeCampaignsCount} active · ${activeChannelCampaigns.length} total campaigns`,
      barsFilled:
        totalEngagement > 0 || activeChannelCampaigns.length > 0 ? 11 : 2,
      icon: TrendingUp,
    },
  ];

  const rawBreakdown = [
    {
      key: "facebook" as const,
      name: "Facebook",
      raw: (fbMetrics?.reach ?? 0) || (fbMetrics?.impressionsOrViews ?? 0),
      color: "#1877F2",
      connected: Boolean(fbMetrics?.connected || metaState.facebookConnected),
      accounts: fbMetrics?.accountNames ?? [],
      views: fbMetrics?.impressionsOrViews ?? 0,
      engagement: fbMetrics?.engagement ?? 0,
      followers: fbMetrics?.followers ?? 0,
      campaigns: overviewData.campaigns.filter((c) => c.channel === "facebook").length,
      navId: "fb" as DashboardNavId,
    },
    {
      key: "instagram" as const,
      name: "Instagram",
      raw: (igMetrics?.reach ?? 0) || (igMetrics?.impressionsOrViews ?? 0),
      color: "#E1306C",
      connected: Boolean(igMetrics?.connected || metaState.instagramConnected),
      accounts: igMetrics?.accountNames ?? [],
      views: igMetrics?.impressionsOrViews ?? 0,
      engagement: igMetrics?.engagement ?? 0,
      followers: igMetrics?.followers ?? 0,
      campaigns: overviewData.campaigns.filter((c) => c.channel === "instagram").length,
      navId: "instagram" as DashboardNavId,
    },
    {
      key: "linkedin" as const,
      name: "LinkedIn",
      raw: (liMetrics?.reach ?? 0) || (liMetrics?.impressionsOrViews ?? 0),
      color: "#0A66C2",
      connected: Boolean(liMetrics?.connected || linkedInConnected),
      accounts: liMetrics?.accountNames ?? [],
      views: liMetrics?.impressionsOrViews ?? 0,
      engagement: liMetrics?.engagement ?? 0,
      followers: liMetrics?.followers ?? 0,
      campaigns: overviewData.campaigns.filter((c) => c.channel === "linkedin").length,
      navId: "linkedin" as DashboardNavId,
    },
  ];

  const breakdownTotal = rawBreakdown.reduce((sum, item) => sum + item.raw, 0);
  const channelBreakdown = rawBreakdown.map((item) => ({
    ...item,
    count: formatCompactNumber(item.raw),
    pct: breakdownTotal > 0 ? Math.round((item.raw / breakdownTotal) * 100) : 0,
  }));

  const filteredBreakdown = channelBreakdown.filter((c) => {
    const matchesSearch = c.name
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (selectedChannel === "all") return true;
    return c.key === selectedChannel;
  });

  // Build SVG Donut stroke offsets
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = channelBreakdown.reduce<
    Array<(typeof channelBreakdown)[number] & { dashLen: number; offset: number }>
  >((acc, seg) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].offset - acc[acc.length - 1].dashLen : 0;
    const dashLen = (seg.pct / 100) * donutCircumference;
    acc.push({ ...seg, dashLen, offset: prevOffset });
    return acc;
  }, []);

  // Build real Activity Series: use linkedInDaily when available for LinkedIn/All, otherwise live channel metrics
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

  const safeHoveredIdx = Math.min(
    hoveredBarIdx,
    Math.max(0, activitySeries.length - 1)
  );
  const activePoint = activitySeries[safeHoveredIdx] ?? {
    date: "No data",
    views: 0,
    engaged: 0,
  };

  // SVG Trend polyline across bars
  const maxBarValue = Math.max(
    1,
    ...activitySeries.map((d) => Math.max(d.views, d.engaged))
  );
  const linePoints = activitySeries
    .map((d, idx) => {
      const x = ((idx + 0.5) / Math.max(1, activitySeries.length)) * 100;
      const y = 100 - (d.engaged / maxBarValue) * 100;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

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
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileOpen(true)}
          userName={user.name}
          userEmail={user.email}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 sm:p-7 lg:p-8 max-w-[1400px] w-full mx-auto">
          {/* ============================================================
              VIEW 1: MAIN CAMPAIGN OVERVIEW (Image 4 Layout in White & Orange)
             ============================================================ */}
          {activeNav === "dashboard" && (
            <div className="space-y-6">
              {/* Top Greeting & Controls Row */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-stone-500 mb-1">
                    Welcome back, {user.name} 👋
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#141210]">
                    Here&apos;s your campaign overview
                  </h1>
                  <p className="text-xs sm:text-sm text-stone-500 mt-1">
                    Monitor cross-channel reach, post velocity, and BYOS storage connectors.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDays((prev) => (prev === 7 ? 30 : prev === 30 ? 90 : 7))
                    }
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-orange-200/80 text-xs font-medium text-[#141210] hover:border-[#EA580C] transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span>Last {days} days</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNav("meta")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Connect Channel</span>
                  </button>
                </div>
              </div>

              {/* Reusable Active Channel Top Tab Bar (Meta + LinkedIn) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <ChannelTabBar
                  value={selectedChannel}
                  onChange={setSelectedChannel}
                  connected={{
                    facebook: metaState.facebookConnected,
                    instagram: metaState.instagramConnected,
                    linkedin: linkedInConnected,
                  }}
                />
                {selectedChannel !== "all" && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveNav(
                        selectedChannel === "facebook"
                          ? "fb"
                          : selectedChannel
                      )
                    }
                    className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
                  >
                    Open {selectedChannel === "facebook" ? "Facebook" : selectedChannel === "instagram" ? "Instagram" : "LinkedIn"} integration →
                  </button>
                )}
              </div>

              {/* 4 Live KPI Stat Cards Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {kpiCards.map((card) => {
                  const IconComp = card.icon;
                  return (
                    <div
                      key={card.label}
                      className="rounded-2xl bg-white border border-orange-200/70 p-5 shadow-[0_6px_24px_-16px_rgba(234,88,12,0.14)] hover:border-orange-300 transition-all"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-stone-500">
                          {card.label}
                        </span>
                        <span className="w-7 h-7 rounded-lg bg-[#FFF9F4] border border-orange-200/80 text-[#EA580C] flex items-center justify-center">
                          <IconComp className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <span className="block text-2xl sm:text-3xl font-bold tracking-tight text-[#141210]">
                            {card.value}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#EA580C] mt-1">
                            <ArrowUpRight className="w-3 h-3" />
                            <span className="text-stone-500 font-normal">
                              {card.subLabel}
                            </span>
                          </span>
                        </div>

                        {/* Tick Progress Bars */}
                        <div
                          aria-hidden="true"
                          className="flex items-end gap-[2.5px] h-7 pb-1"
                        >
                          {Array.from({ length: 16 }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`w-[2px] h-5 rounded-full ${
                                idx < card.barsFilled
                                  ? "bg-[#EA580C]"
                                  : "bg-orange-100"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom 2-Card Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Card: Live Cross-Channel Bar + Trend Chart */}
                <div className="lg:col-span-7 rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)]">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                    <div>
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-[#EA580C]" />
                        <h2 className="text-base font-semibold text-[#141210]">
                          Channel Activity
                        </h2>
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {linkedInDailySeries
                          ? `Daily impressions and clicks across the last ${days} days.`
                          : "Live views and engagement across your connected channels."}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-[11px] font-medium text-stone-500">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
                        Views
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-300" />
                        Engaged
                      </span>
                    </div>
                  </div>

                  {/* Interactive Chart Area */}
                  <div className="relative h-56 sm:h-64 pt-6 flex items-end justify-between gap-2 sm:gap-3 border-b border-orange-100 pb-2">
                    {/* Floating Active Tooltip */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-10 rounded-xl bg-[#FFF9F4] border border-orange-200/85 px-3.5 py-2 shadow-sm text-xs">
                      <div className="font-semibold text-[#141210]">
                        {activePoint.date}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 text-[11px] text-stone-600">
                        <span>
                          Views:{" "}
                          <strong className="text-[#EA580C]">
                            {formatCompactNumber(activePoint.views)}
                          </strong>
                        </span>
                        <span>
                          Engaged:{" "}
                          <strong className="text-[#141210]">
                            {formatCompactNumber(activePoint.engaged)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* SVG Overlay Trend Line */}
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-2 top-8 w-full h-[calc(100%-2.5rem)]"
                    >
                      <polyline
                        fill="none"
                        stroke="#FB923C"
                        strokeWidth="1.2"
                        vectorEffect="non-scaling-stroke"
                        points={linePoints}
                      />
                    </svg>

                    {activitySeries.map((bar, idx) => {
                      const isActive = idx === safeHoveredIdx;
                      const heightPct =
                        bar.views > 0
                          ? Math.max(8, Math.round((bar.views / maxBarValue) * 100))
                          : 4;
                      return (
                        <button
                          key={`${bar.date}-${idx}`}
                          type="button"
                          onMouseEnter={() => setHoveredBarIdx(idx)}
                          onFocus={() => setHoveredBarIdx(idx)}
                          onClick={() => setHoveredBarIdx(idx)}
                          aria-label={`${bar.date}: ${bar.views} views`}
                          className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                        >
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[32px] rounded-t-lg transition-all duration-200 relative ${
                              isActive
                                ? "bg-gradient-to-t from-[#EA580C] to-[#FB923C] shadow-[0_8px_18px_-4px_rgba(234,88,12,0.45)]"
                                : "bg-orange-100/80 group-hover:bg-orange-200/90"
                            }`}
                          >
                            {isActive && (
                              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#EA580C]" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* X-Axis Labels */}
                  <div className="flex items-center justify-between text-[10px] text-stone-400 pt-2">
                    {activitySeries.map((bar, idx) => (
                      <span key={`${bar.date}-lbl-${idx}`} className="truncate">
                        {bar.date}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right Card: Donut Breakdown by Social Platform */}
                <div className="lg:col-span-5 rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#EA580C]" />
                      <h2 className="text-base font-semibold text-[#141210]">
                        Reach by Platform
                      </h2>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Live distribution across Facebook, Instagram, and LinkedIn.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-6 my-auto py-4">
                    {/* SVG Multi-Segment Donut */}
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                      <svg
                        viewBox="0 0 160 160"
                        className="w-full h-full -rotate-90"
                      >
                        <circle
                          cx="80"
                          cy="80"
                          r={donutRadius}
                          fill="none"
                          stroke="#FFF7ED"
                          strokeWidth="16"
                        />
                        {donutSegments.map((seg) => (
                          <circle
                            key={seg.name}
                            cx="80"
                            cy="80"
                            r={donutRadius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="16"
                            strokeDasharray={`${seg.dashLen} ${donutCircumference}`}
                            strokeDashoffset={seg.offset}
                            strokeLinecap="butt"
                          />
                        ))}
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl font-bold text-[#141210]">
                          {loadingOverview ? "..." : formatCompactNumber(breakdownTotal)}
                        </span>
                        <span className="text-[11px] text-stone-400">
                          Total Reach
                        </span>
                      </div>
                    </div>

                    {/* Legend List */}
                    <ul className="w-full space-y-2.5 text-xs">
                      {filteredBreakdown.map((item) => (
                        <li
                          key={item.name}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="flex items-center gap-2 text-stone-600 font-medium">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span>{item.name}</span>
                          </span>
                          <span className="flex items-center gap-3 tabular-nums">
                            <span className="font-semibold text-[#141210]">
                              {item.count}
                            </span>
                            <span className="text-stone-400 w-7 text-right">
                              {item.pct}%
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* New Live Channel Breakdown & Campaigns Summary Section */}
              <div className="rounded-2xl bg-white border border-orange-200/70 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#141210]">
                      Connected Channels &amp; Live Summary
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Real-time metrics pulled from your connected Meta and LinkedIn integrations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav("campaigns")}
                    className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
                  >
                    Manage All Campaigns →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {filteredBreakdown.map((ch) => (
                    <div
                      key={ch.key}
                      className="rounded-2xl border border-orange-100 bg-[#FFFBF7] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: ch.color }}
                            />
                            <h3 className="text-sm font-semibold text-[#141210]">
                              {ch.name}
                            </h3>
                          </div>
                          <p className="text-[11px] text-stone-500 mt-1 truncate">
                            {ch.accounts.length > 0
                              ? ch.accounts.join(", ")
                              : "No account connected"}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            ch.connected
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-stone-100 text-stone-500 border-stone-200"
                          }`}
                        >
                          {ch.connected ? "Connected" : "Offline"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-orange-100/80">
                        <div>
                          <span className="text-[10px] text-stone-400 block">
                            Reach / Views
                          </span>
                          <span className="font-semibold text-[#141210]">
                            {formatCompactNumber(ch.raw || ch.views)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-400 block">
                            Engagement
                          </span>
                          <span className="font-semibold text-[#141210]">
                            {formatCompactNumber(ch.engagement)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-400 block">
                            Followers
                          </span>
                          <span className="font-semibold text-[#141210]">
                            {formatCompactNumber(ch.followers)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-stone-400 block">
                            Campaigns
                          </span>
                          <span className="font-semibold text-[#141210]">
                            {ch.campaigns}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveNav(ch.navId)}
                        className="w-full py-1.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-[11px] font-semibold text-[#EA580C] cursor-pointer transition-colors"
                      >
                        Open {ch.name} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================
              VIEW 2: SOCIAL INTEGRATION CHANNEL DETAIL PANEL
             ============================================================ */}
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
                      <span className="text-stone-500 block mb-1">Sync Status</span>
                      <strong className="text-sm text-[#141210]">
                        {connectedMap[activeNav] ? "Active OAuth Session" : "Not Connected"}
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                      <span className="text-stone-500 block mb-1">Data Storage</span>
                      <strong className="text-sm text-[#EA580C]">
                        BYOS Direct Write
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                      <span className="text-stone-500 block mb-1">Zero Retention</span>
                      <strong className="text-sm text-[#141210]">
                        PII Hashed In Memory
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================
              VIEW 3A: REAL BYOS MONGODB CONNECTOR MODULE
             ============================================================ */}
          {activeNav === "mongodb" && (
            <MongoDBPage onBack={() => setActiveNav("dashboard")} />
          )}

          {/* ============================================================
              VIEW 3B: REAL BYOS AWS S3 CONNECTOR MODULE
             ============================================================ */}
          {activeNav === "aws" && (
            <AWSPage onBack={() => setActiveNav("dashboard")} />
          )}

          {/* ============================================================
              VIEW 3C: REAL BYOS GCP GCS CONNECTOR MODULE
             ============================================================ */}
          {activeNav === "gcp" && (
            <GCPPage onBack={() => setActiveNav("dashboard")} />
          )}

          {/* ============================================================
              VIEW 3D: REAL BYOS GOOGLE DRIVE CONNECTOR MODULE
             ============================================================ */}
          {activeNav === "google-drive" && (
            <GoogleDrivePage onBack={() => setActiveNav("dashboard")} />
          )}

          {/* ============================================================
              VIEW 4A: REAL CAMPAIGNS & CREATIVE STUDIO MODULES
             ============================================================ */}
          {activeNav === "campaigns" && (
            <AllCampaignsPage
              connected={{
                facebook: metaState.facebookConnected,
                instagram: metaState.instagramConnected,
                linkedin: linkedInConnected,
              }}
              onOpenIntegration={(ch) => setActiveNav(ch)}
            />
          )}

          {activeNav === "calendar" && (
            <CampaignCalendarPage
              connected={{
                facebook: metaState.facebookConnected,
                instagram: metaState.instagramConnected,
                linkedin: linkedInConnected,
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
                linkedin: linkedInConnected,
              }}
            />
          )}

          {/* ============================================================
              VIEW 4B: INSIGHTS & SETTINGS MODULES
             ============================================================ */}
          {(activeNav === "channels" ||
            activeNav === "sentiment" ||
            activeNav === "audiences" ||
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
                    {activeNav === "audiences" &&
                      "Build and sync zero-retention CRM & matched audiences to LinkedIn and Meta."}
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
                  {activeNav === "audiences" && (
                    <button
                      type="button"
                      onClick={() => setActiveNav("linkedin")}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer"
                    >
                      Open LinkedIn Audience Builder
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
                    linkedin: linkedInConnected,
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">Meta Integration</span>
                  <strong className="text-sm text-[#141210]">
                    {metaState.metaConnected ? "Connected" : "Not Connected"}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">Facebook &amp; Instagram</span>
                  <strong className="text-sm text-[#141210]">
                    {metaState.facebookConnected ? "FB Active" : "FB Off"} ·{" "}
                    {metaState.instagramConnected ? "IG Active" : "IG Off"}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">Data Retention</span>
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
