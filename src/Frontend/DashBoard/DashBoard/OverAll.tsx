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

interface SessionUser {
  email: string;
  name: string;
  role: string;
  company: string;
}

const KPI_CARDS = [
  {
    label: "Total Reach",
    value: "542K",
    delta: "18%",
    direction: "up" as const,
    barsFilled: 11,
    icon: Activity,
  },
  {
    label: "Published Posts",
    value: "48",
    delta: "27%",
    direction: "up" as const,
    barsFilled: 13,
    icon: CheckCircle2,
  },
  {
    label: "Active Channels",
    value: "6",
    delta: "100%",
    direction: "up" as const,
    barsFilled: 10,
    icon: Layers,
  },
  {
    label: "Campaign ROAS",
    value: "4.2x",
    delta: "14%",
    direction: "up" as const,
    barsFilled: 12,
    icon: TrendingUp,
  },
];

const ACTIVITY_SERIES = [
  { date: "Oct 1", views: 22, engaged: 14 },
  { date: "Oct 3", views: 26, engaged: 16 },
  { date: "Oct 5", views: 24, engaged: 18 },
  { date: "Oct 7", views: 19, engaged: 12 },
  { date: "Oct 9", views: 31, engaged: 20 },
  { date: "Oct 11", views: 16, engaged: 11 },
  { date: "Oct 13", views: 28, engaged: 19 },
  { date: "Oct 15", views: 34, engaged: 24 },
  { date: "Oct 17", views: 21, engaged: 15 },
  { date: "Oct 19", views: 29, engaged: 18 },
  { date: "Oct 21", views: 32, engaged: 22 },
  { date: "Oct 23", views: 25, engaged: 16 },
  { date: "Oct 25", views: 18, engaged: 12 },
  { date: "Oct 27", views: 27, engaged: 19 },
  { date: "Oct 29", views: 38, engaged: 26 },
  { date: "Oct 31", views: 23, engaged: 15 },
];

const CHANNEL_BREAKDOWN = [
  { name: "Instagram", count: "218K", pct: 40, color: "#EA580C" },
  { name: "Facebook", count: "142K", pct: 26, color: "#FB923C" },
  { name: "LinkedIn", count: "94K", pct: 18, color: "#FDBA74" },
  { name: "TikTok & Snap", count: "56K", pct: 10, color: "#FED7AA" },
  { name: "Google Ads", count: "32K", pct: 6, color: "#44403C" },
];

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
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number>(7);
  const [dateRange, setDateRange] = useState("Oct 1 - Oct 31, 2026");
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

  const activePoint = ACTIVITY_SERIES[hoveredBarIdx] ?? ACTIVITY_SERIES[7];
  const isMetaView =
    activeNav === "meta" || activeNav === "fb" || activeNav === "instagram";
  const isChannelView = isMetaView || activeNav in CHANNEL_META;

  const filteredBreakdown = CHANNEL_BREAKDOWN.filter((c) => {
    const matchesSearch = c.name
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (selectedChannel === "all") return true;
    return c.name.toLowerCase() === selectedChannel;
  });

  // Build SVG Donut stroke offsets
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = CHANNEL_BREAKDOWN.reduce<
    Array<(typeof CHANNEL_BREAKDOWN)[number] & { dashLen: number; offset: number }>
  >((acc, seg) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].offset - acc[acc.length - 1].dashLen : 0;
    const dashLen = (seg.pct / 100) * donutCircumference;
    acc.push({ ...seg, dashLen, offset: prevOffset });
    return acc;
  }, []);

  // SVG Trend polyline across bars
  const maxBarValue = 40;
  const linePoints = ACTIVITY_SERIES.map((d, idx) => {
    const x = ((idx + 0.5) / ACTIVITY_SERIES.length) * 100;
    const y = 100 - (d.engaged / maxBarValue) * 100;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");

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
                      setDateRange((prev) =>
                        prev === "Oct 1 - Oct 31, 2026"
                          ? "Last 30 days"
                          : "Oct 1 - Oct 31, 2026"
                      )
                    }
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-orange-200/80 text-xs font-medium text-[#141210] hover:border-[#EA580C] transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                    <span>{dateRange}</span>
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

              {/* 4 KPI Stat Cards Row (with Image 4 Vertical Tick Meters) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {KPI_CARDS.map((card) => {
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
                            <span>{card.delta}</span>
                            <span className="text-stone-400 font-normal">
                              vs last month
                            </span>
                          </span>
                        </div>

                        {/* Image 4 Tick Progress Bars */}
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

              {/* Bottom 2-Card Charts Row (Image 4 Style) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Card: Cross-Channel Bar + Trend Chart */}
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
                        Cross-platform views and engagement velocity over time.
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-[11px] font-medium text-stone-500">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
                        Views (K)
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-300" />
                        Engaged (K)
                      </span>
                    </div>
                  </div>

                  {/* Interactive Chart Area */}
                  <div className="relative h-56 sm:h-64 pt-6 flex items-end justify-between gap-1.5 sm:gap-2.5 border-b border-orange-100 pb-2">
                    {/* Floating Active Tooltip */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-10 rounded-xl bg-[#FFF9F4] border border-orange-200/85 px-3.5 py-2 shadow-sm text-xs">
                      <div className="font-semibold text-[#141210]">
                        {activePoint.date}, 2026
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 text-[11px] text-stone-600">
                        <span>
                          Views:{" "}
                          <strong className="text-[#EA580C]">
                            {activePoint.views}K
                          </strong>
                        </span>
                        <span>
                          Engaged:{" "}
                          <strong className="text-[#141210]">
                            {activePoint.engaged}K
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

                    {ACTIVITY_SERIES.map((bar, idx) => {
                      const isActive = idx === hoveredBarIdx;
                      const heightPct = Math.round((bar.views / maxBarValue) * 100);
                      return (
                        <button
                          key={bar.date}
                          type="button"
                          onMouseEnter={() => setHoveredBarIdx(idx)}
                          onFocus={() => setHoveredBarIdx(idx)}
                          onClick={() => setHoveredBarIdx(idx)}
                          aria-label={`${bar.date}: ${bar.views}K views`}
                          className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                        >
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[24px] rounded-t-lg transition-all duration-200 relative ${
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
                    <span>Oct 1</span>
                    <span>Oct 7</span>
                    <span>Oct 15</span>
                    <span>Oct 23</span>
                    <span>Oct 31</span>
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
                      Distribution across all connected social channels.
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
                          542K
                        </span>
                        <span className="text-[11px] text-stone-400">
                          Total Views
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
