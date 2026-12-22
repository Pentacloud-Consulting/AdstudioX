"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Cloud,
  Database,
  FolderKanban,
  HardDrive,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Megaphone,
  MessageSquareHeart,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Send,
  Settings,
  Share2,
  UploadCloud,
  Users,
  X,
} from "lucide-react";

export type DashboardNavId =
  | "dashboard"
  | "publisher"
  | "channels"
  | "campaigns"
  | "calendar"
  | "sentiment"
  | "assets"
  | "templates"
  | "audiences"
  | "audience-upload"
  | "settings"
  | "meta"
  | "fb"
  | "instagram"
  | "linkedin"
  | "tiktok"
  | "snapchat"
  | "google-ads"
  | "mongodb"
  | "aws"
  | "gcp"
  | "google-drive";

type AccordionSection =
  | "campaigns"
  | "creative"
  | "insights"
  | "social"
  | "storage"
  | null;

export const DASHBOARD_NAV_LABELS: Record<DashboardNavId, string[]> = {
  dashboard: ["Dashboard", "Overview"],
  publisher: ["Publisher", "Unified Composer"],
  channels: ["Growth & Insights", "Social Channels"],
  campaigns: ["Campaigns", "All Campaigns"],
  calendar: ["Campaigns", "Campaign Calendar"],
  sentiment: ["Growth & Insights", "Sentiment Analysis"],
  assets: ["Creative Studio", "Assets"],
  templates: ["Creative Studio", "Templates"],
  audiences: ["Growth & Insights", "Audience Builder"],
  "audience-upload": ["Growth & Insights", "Audience Upload & Lookalike"],
  settings: ["Settings", "Workspace & BYOS"],
  meta: ["Social Integrations", "Meta"],
  fb: ["Social Integrations", "Meta", "Facebook"],
  instagram: ["Social Integrations", "Meta", "Instagram"],
  linkedin: ["Social Integrations", "LinkedIn"],
  tiktok: ["Social Integrations", "TikTok"],
  snapchat: ["Social Integrations", "Snapchat"],
  "google-ads": ["Social Integrations", "Google Ads"],
  mongodb: ["Storage", "Storage Option", "MongoDB"],
  aws: ["Storage", "Storage Option", "AWS"],
  gcp: ["Storage", "Storage Option", "GCP"],
  "google-drive": ["Storage", "Storage Option", "Google Drive"],
};

function MetaBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="meta-sidebar-grad" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#0081FB" />
          <stop offset="100%" stopColor="#0064E0" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#meta-sidebar-grad)" />
      <path
        d="M7.2 15.8c-1.5 0-2.5-1.2-2.5-3.1 0-2.4 1.6-4.7 3.4-4.7 1.3 0 2.3 1 3.9 3.3 1.6-2.3 2.6-3.3 3.9-3.3 1.8 0 3.4 2.3 3.4 4.7 0 1.9-1 3.1-2.5 3.1-1.3 0-2.2-.9-3.8-3.1l-1-1.4-1 1.4c-1.6 2.2-2.5 3.1-3.8 3.1Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FacebookBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#1877F2" />
      <path
        d="M15.4 12.8l.45-2.85H13.1V8.1c0-.78.38-1.54 1.6-1.54h1.24V4.13S14.81 3.9 13.73 3.9c-2.25 0-3.72 1.36-3.72 3.83v2.22H7.5v2.85h2.51V20.1h3.09v-7.3h2.3z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function InstagramBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="ig-sidebar-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FD5949" />
          <stop offset="45%" stopColor="#D6249F" />
          <stop offset="100%" stopColor="#285AEB" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#ig-sidebar-grad)" />
      <rect
        x="5.3"
        y="5.3"
        width="13.4"
        height="13.4"
        rx="4"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle cx="12" cy="12" r="3.1" fill="none" stroke="#FFFFFF" strokeWidth="1.75" />
      <circle cx="16.1" cy="7.9" r="0.95" fill="#FFFFFF" />
    </svg>
  );
}

function LinkedInBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#0A66C2" />
      <path
        d="M7.65 9.65a1.45 1.45 0 1 1 0-2.9 1.45 1.45 0 0 1 0 2.9ZM6.4 10.9h2.5v7.6H6.4v-7.6Zm4.1 0h2.4v1.05h.04c.34-.64 1.17-1.31 2.4-1.31 2.56 0 3.04 1.68 3.04 3.87v3.99h-2.5v-3.54c0-.84-.02-1.93-1.18-1.93-1.18 0-1.36.92-1.36 1.87v3.6H10.5v-7.6Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function TikTokBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#141210" />
      <path
        d="M15.45 5.4c.35 1.55 1.4 2.7 2.95 2.95v2.25a5.55 5.55 0 0 1-2.95-.9v4.45a4.45 4.45 0 1 1-3.95-4.42v2.32a2.15 2.15 0 1 0 1.65 2.08V5.4h2.3Z"
        transform="translate(-0.4 -0.35)"
        fill="#25F4EE"
      />
      <path
        d="M15.45 5.4c.35 1.55 1.4 2.7 2.95 2.95v2.25a5.55 5.55 0 0 1-2.95-.9v4.45a4.45 4.45 0 1 1-3.95-4.42v2.32a2.15 2.15 0 1 0 1.65 2.08V5.4h2.3Z"
        transform="translate(0.4 0.35)"
        fill="#FE2C55"
      />
      <path
        d="M15.45 5.4c.35 1.55 1.4 2.7 2.95 2.95v2.25a5.55 5.55 0 0 1-2.95-.9v4.45a4.45 4.45 0 1 1-3.95-4.42v2.32a2.15 2.15 0 1 0 1.65 2.08V5.4h2.3Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function SnapchatBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect
        x="0.5"
        y="0.5"
        width="23"
        height="23"
        rx="5.5"
        fill="#FFFC00"
        stroke="#EAB308"
        strokeWidth="0.9"
      />
      <path
        d="M12 5.5 C9.75 5.5 8.4 7.0 8.4 9.3 L8.4 10.7 C7.85 10.55 7.2 10.65 6.95 10.95 C6.72 11.22 6.82 11.65 7.22 11.82 C7.58 11.98 7.95 12.12 8.15 12.3 C8.32 12.45 8.28 12.72 8.12 12.98 C7.55 13.9 6.7 14.55 5.75 14.95 C5.38 15.1 5.35 15.55 5.85 15.75 C6.38 15.95 6.9 16.05 7.25 16.25 C7.55 16.42 7.8 16.82 8.35 16.82 C8.92 16.82 9.45 16.82 10.0 17.15 C10.62 17.52 11.15 18.2 12 18.2 C12.85 18.2 13.38 17.52 14.0 17.15 C14.55 16.82 15.08 16.82 15.65 16.82 C16.2 16.82 16.45 16.42 16.75 16.25 C17.1 16.05 17.62 15.95 18.15 15.75 C18.65 15.55 18.62 15.1 18.25 14.95 C17.3 14.55 16.45 13.9 15.88 12.98 C15.72 12.72 15.68 12.45 15.85 12.3 C16.05 12.12 16.42 11.98 16.78 11.82 C17.18 11.65 17.28 11.22 17.05 10.95 C16.8 10.65 16.15 10.55 15.6 10.7 L15.6 9.3 C15.6 7.0 14.25 5.5 12 5.5 Z"
        fill="#FFFFFF"
        stroke="#141210"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GoogleAdsBrandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#FFFFFF" stroke="#E7E5E4" strokeWidth="1" />
      <path
        d="M5.6 15.8l5.15-9.05a1.85 1.85 0 0 1 3.22 1.82L8.82 17.62a1.85 1.85 0 0 1-3.22-1.82Z"
        fill="#FBBC04"
      />
      <path
        d="M13.97 6.75l5.15 9.05a1.85 1.85 0 0 1-3.22 1.82l-5.15-9.05a1.85 1.85 0 0 1 3.22-1.82Z"
        fill="#4285F4"
      />
      <circle cx="7.2" cy="16.7" r="2.05" fill="#34A853" />
    </svg>
  );
}

const SOCIAL_INTEGRATIONS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType;
}[] = [
  { id: "meta", label: "Meta", icon: MetaBrandIcon },
  { id: "linkedin", label: "LinkedIn", icon: LinkedInBrandIcon },
  { id: "tiktok", label: "TikTok", icon: TikTokBrandIcon },
  { id: "snapchat", label: "Snapchat", icon: SnapchatBrandIcon },
  { id: "google-ads", label: "Google Ads", icon: GoogleAdsBrandIcon },
];

const META_SUB_ITEMS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType;
}[] = [
  { id: "fb", label: "Facebook", icon: FacebookBrandIcon },
  { id: "instagram", label: "Instagram", icon: InstagramBrandIcon },
];

const STORAGE_OPTIONS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "mongodb", label: "MongoDB", icon: Database },
  { id: "aws", label: "AWS", icon: Cloud },
  { id: "gcp", label: "GCP", icon: FolderKanban },
  { id: "google-drive", label: "Google Drive", icon: HardDrive },
];

const CAMPAIGN_OPTIONS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "campaigns", label: "All Campaigns", icon: Megaphone },
  { id: "calendar", label: "Campaign Calendar", icon: CalendarDays },
];

const CREATIVE_OPTIONS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "assets", label: "Assets", icon: ImageIcon },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
];

const INSIGHTS_OPTIONS: {
  id: DashboardNavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "channels", label: "Social Channels", icon: Radio },
  { id: "sentiment", label: "Sentiment Analysis", icon: MessageSquareHeart },
  { id: "audiences", label: "Audience Builder", icon: Users },
  { id: "audience-upload", label: "Audience Upload", icon: UploadCloud },
];

const CAMPAIGN_IDS = new Set<DashboardNavId>(CAMPAIGN_OPTIONS.map((i) => i.id));
const CREATIVE_IDS = new Set<DashboardNavId>(CREATIVE_OPTIONS.map((i) => i.id));
const INSIGHTS_IDS = new Set<DashboardNavId>(INSIGHTS_OPTIONS.map((i) => i.id));

const SOCIAL_IDS = new Set<DashboardNavId>([
  "meta",
  "fb",
  "instagram",
  "linkedin",
  "tiktok",
  "snapchat",
  "google-ads",
]);
const STORAGE_IDS = new Set<DashboardNavId>(STORAGE_OPTIONS.map((i) => i.id));

function getPrimaryButtonClasses(highlighted: boolean, collapsed: boolean): string {
  const layout = collapsed
    ? "w-11 h-11 mx-auto flex items-center justify-center rounded-xl"
    : "w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl";

  const theme = highlighted
    ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_6px_18px_-8px_rgba(234,88,12,0.25)]"
    : "bg-white/60 text-[#141210]/85 border border-orange-100/80 hover:bg-white hover:text-[#EA580C] hover:border-orange-200/80";

  return `${layout} text-sm font-semibold transition-all cursor-pointer ${theme}`;
}

interface SideBarProps {
  activeNav: DashboardNavId;
  onSelectNav: (id: DashboardNavId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userEmail: string;
  metaConnected?: boolean;
  facebookConnected?: boolean;
  instagramConnected?: boolean;
}

export default function SideBar({
  activeNav,
  onSelectNav,
  mobileOpen,
  onCloseMobile,
  userEmail,
  metaConnected: metaConnectedProp,
  facebookConnected: facebookConnectedProp,
  instagramConnected: instagramConnectedProp,
}: SideBarProps) {
  const [openSection, setOpenSection] = useState<AccordionSection>(() => {
    if (CAMPAIGN_IDS.has(activeNav)) return "campaigns";
    if (CREATIVE_IDS.has(activeNav)) return "creative";
    if (INSIGHTS_IDS.has(activeNav)) return "insights";
    if (SOCIAL_IDS.has(activeNav)) return "social";
    if (STORAGE_IDS.has(activeNav)) return "storage";
    return null;
  });

  useEffect(() => {
    if (CAMPAIGN_IDS.has(activeNav)) setOpenSection("campaigns");
    else if (CREATIVE_IDS.has(activeNav)) setOpenSection("creative");
    else if (INSIGHTS_IDS.has(activeNav)) setOpenSection("insights");
    else if (SOCIAL_IDS.has(activeNav)) setOpenSection("social");
    else if (STORAGE_IDS.has(activeNav)) setOpenSection("storage");
    else setOpenSection(null);
  }, [activeNav]);
  const [collapsed, setCollapsed] = useState(false);
  const [fetchedMetaState, setFetchedMetaState] = useState<{
    metaConnected: boolean;
    facebookConnected: boolean;
    instagramConnected: boolean;
  }>({
    metaConnected: false,
    facebookConnected: false,
    instagramConnected: false,
  });

  useEffect(() => {
    if (
      typeof metaConnectedProp === "boolean" &&
      typeof facebookConnectedProp === "boolean" &&
      typeof instagramConnectedProp === "boolean"
    ) {
      return;
    }
    let active = true;
    const loadStatus = () => {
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
              setFetchedMetaState({
                metaConnected: isMeta,
                facebookConnected: isMeta && (data.facebookCount ?? 0) > 0,
                instagramConnected: isMeta && (data.instagramCount ?? 0) > 0,
              });
            }
          }
        )
        .catch(() => {});
    };
    loadStatus();
    window.addEventListener("adstudiox:meta-status-changed", loadStatus);
    return () => {
      active = false;
      window.removeEventListener("adstudiox:meta-status-changed", loadStatus);
    };
  }, [metaConnectedProp, facebookConnectedProp, instagramConnectedProp]);

  const metaConnected =
    typeof metaConnectedProp === "boolean"
      ? metaConnectedProp
      : fetchedMetaState.metaConnected;
  const facebookConnected =
    typeof facebookConnectedProp === "boolean"
      ? facebookConnectedProp
      : fetchedMetaState.facebookConnected;
  const instagramConnected =
    typeof instagramConnectedProp === "boolean"
      ? instagramConnectedProp
      : fetchedMetaState.instagramConnected;

  const visibleMetaSubItems = META_SUB_ITEMS.filter((sub) =>
    sub.id === "fb" ? facebookConnected : instagramConnected
  );

  const isCampaignsActive =
    openSection === "campaigns" || CAMPAIGN_IDS.has(activeNav);
  const isCreativeActive =
    openSection === "creative" || CREATIVE_IDS.has(activeNav);
  const isInsightsActive =
    openSection === "insights" || INSIGHTS_IDS.has(activeNav);
  const isSocialActive = openSection === "social" || SOCIAL_IDS.has(activeNav);
  const isStorageActive = openSection === "storage" || STORAGE_IDS.has(activeNav);

  const handleSelect = (id: DashboardNavId) => {
    onSelectNav(id);
    onCloseMobile();
  };

  const handleSelectDashboard = () => {
    setOpenSection(null);
    handleSelect("dashboard");
  };

  const toggleSection = (section: Exclude<AccordionSection, null>, isCollapsed: boolean) => {
    if (isCollapsed) {
      setCollapsed(false);
      setOpenSection(section);
      return;
    }
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && collapsed;
    const campaignsExpanded = !isCollapsed && openSection === "campaigns";
    const creativeExpanded = !isCollapsed && openSection === "creative";
    const insightsExpanded = !isCollapsed && openSection === "insights";
    const socialExpanded = !isCollapsed && openSection === "social";
    const storageExpanded = !isCollapsed && openSection === "storage";

    return (
      <aside
        className={`h-full flex flex-col justify-between bg-[#FFFBF7] border-r border-orange-200/70 select-none font-sans transition-[width] duration-200 ease-out ${
          isCollapsed ? "w-[78px]" : "w-[264px]"
        }`}
      >
        <div className={`flex-1 overflow-y-auto py-5 ${isCollapsed ? "px-2.5" : "px-4"}`}>
          {/* Top Brand Lockup */}
          <div
            className={`mb-6 ${
              isCollapsed
                ? "flex justify-center"
                : "flex items-center justify-between px-1"
            }`}
          >
            <Link
              href="/"
              title="adstudioX Home"
              className="flex items-center gap-2.5 group min-w-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/Logo/ax-logo.jpg"
                alt="adstudioX logo"
                className="w-8 h-8 rounded-xl object-contain bg-white border border-orange-200/80 p-0.5 shrink-0 shadow-[0_6px_16px_rgba(234,88,12,0.16)]"
              />
              {!isCollapsed && (
                <div className="min-w-0">
                  <span className="block text-base font-semibold tracking-[-0.03em] text-[#141210] leading-tight truncate">
                    adstudio<span className="font-extrabold text-[#EA580C]">X</span>
                  </span>
                  <span className="block text-[10px] font-medium text-stone-400 truncate">
                    Pentalcloud Studio
                  </span>
                </div>
              )}
            </Link>

            {isMobileDrawer && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close Sidebar"
                className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:text-[#EA580C] hover:bg-orange-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Navigation (Dashboard, Social Integrations, Storage) */}
          <nav aria-label="Workspace navigation" className="space-y-2.5">
            {/* 1. Dashboard */}
            <div>
              <button
                type="button"
                onClick={handleSelectDashboard}
                title={isCollapsed ? "Dashboard" : undefined}
                className={getPrimaryButtonClasses(activeNav === "dashboard", isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <LayoutDashboard className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Dashboard</span>}
                </span>
              </button>
            </div>

            {/* 1b. Unified Post Publisher */}
            <div>
              <Link
                href="/publisher"
                onClick={onCloseMobile}
                title={isCollapsed ? "Post Publisher" : undefined}
                className={getPrimaryButtonClasses(activeNav === "publisher", isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Send className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Publisher</span>}
                </span>
              </Link>
            </div>

            {/* 2. Social Integrations Accordion (3rd item) */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("social", isCollapsed)}
                aria-expanded={socialExpanded}
                title={isCollapsed ? "Social Integrations" : undefined}
                className={getPrimaryButtonClasses(isSocialActive, isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Share2 className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Social Integrations</span>}
                </span>
                {!isCollapsed && (
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                      socialExpanded ? "rotate-90 text-[#EA580C]" : "rotate-0"
                    }`}
                  />
                )}
              </button>

              {socialExpanded && (
                <ul className="mt-2 ml-4 pl-3 border-l border-orange-200/80 space-y-1">
                  {SOCIAL_INTEGRATIONS.map((item) => {
                    const IconComp = item.icon;
                    const isMetaParent = item.id === "meta";
                    const isActive =
                      activeNav === item.id ||
                      (isMetaParent &&
                        metaConnected &&
                        (activeNav === "fb" || activeNav === "instagram"));
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                            isActive
                              ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_4px_14px_-6px_rgba(234,88,12,0.2)]"
                              : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <IconComp />
                            <span>{item.label}</span>
                          </span>
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                          )}
                        </button>

                        {isMetaParent &&
                          metaConnected &&
                          visibleMetaSubItems.length > 0 && (
                          <ul className="mt-1.5 ml-3.5 pl-2.5 border-l border-orange-200/70 space-y-1">
                            {visibleMetaSubItems.map((sub) => {
                              const SubIcon = sub.icon;
                              const subActive = activeNav === sub.id;
                              return (
                                <li key={sub.id}>
                                  <button
                                    type="button"
                                    onClick={() => handleSelect(sub.id)}
                                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                                      subActive
                                        ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-xs"
                                        : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                                    }`}
                                  >
                                    <span className="flex items-center gap-2">
                                      <SubIcon />
                                      <span>{sub.label}</span>
                                    </span>
                                    {subActive && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 1c. Campaigns Accordion (All Campaigns + Campaign Calendar) */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("campaigns", isCollapsed)}
                aria-expanded={campaignsExpanded}
                title={isCollapsed ? "Campaigns" : undefined}
                className={getPrimaryButtonClasses(isCampaignsActive, isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Megaphone className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Campaigns</span>}
                </span>
                {!isCollapsed && (
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                      campaignsExpanded ? "rotate-90 text-[#EA580C]" : "rotate-0"
                    }`}
                  />
                )}
              </button>

              {campaignsExpanded && (
                <ul className="mt-2 ml-4 pl-3 border-l border-orange-200/80 space-y-1">
                  {CAMPAIGN_OPTIONS.map((item) => {
                    const IconComp = item.icon;
                    const isActive = activeNav === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                            isActive
                              ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_4px_14px_-6px_rgba(234,88,12,0.2)]"
                              : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <IconComp
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? "text-[#EA580C]" : "text-stone-400"
                              }`}
                            />
                            <span>{item.label}</span>
                          </span>
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 1d. Creative Studio Accordion (Assets + Templates) */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("creative", isCollapsed)}
                aria-expanded={creativeExpanded}
                title={isCollapsed ? "Creative Studio" : undefined}
                className={getPrimaryButtonClasses(isCreativeActive, isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Layers className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Creative Studio</span>}
                </span>
                {!isCollapsed && (
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                      creativeExpanded ? "rotate-90 text-[#EA580C]" : "rotate-0"
                    }`}
                  />
                )}
              </button>

              {creativeExpanded && (
                <ul className="mt-2 ml-4 pl-3 border-l border-orange-200/80 space-y-1">
                  {CREATIVE_OPTIONS.map((item) => {
                    const IconComp = item.icon;
                    const isActive = activeNav === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                            isActive
                              ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_4px_14px_-6px_rgba(234,88,12,0.2)]"
                              : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <IconComp
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? "text-[#EA580C]" : "text-stone-400"
                              }`}
                            />
                            <span>{item.label}</span>
                          </span>
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 1e. Growth & Insights Accordion (Social Channels, Sentiment, Audience Builder) */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("insights", isCollapsed)}
                aria-expanded={insightsExpanded}
                title={isCollapsed ? "Growth & Insights" : undefined}
                className={getPrimaryButtonClasses(isInsightsActive, isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Users className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Growth &amp; Insights</span>}
                </span>
                {!isCollapsed && (
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                      insightsExpanded ? "rotate-90 text-[#EA580C]" : "rotate-0"
                    }`}
                  />
                )}
              </button>

              {insightsExpanded && (
                <ul className="mt-2 ml-4 pl-3 border-l border-orange-200/80 space-y-1">
                  {INSIGHTS_OPTIONS.map((item) => {
                    const IconComp = item.icon;
                    const isActive = activeNav === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                            isActive
                              ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_4px_14px_-6px_rgba(234,88,12,0.2)]"
                              : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <IconComp
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? "text-[#EA580C]" : "text-stone-400"
                              }`}
                            />
                            <span>{item.label}</span>
                          </span>
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 3. Storage Accordion */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("storage", isCollapsed)}
                aria-expanded={storageExpanded}
                title={isCollapsed ? "Storage" : undefined}
                className={getPrimaryButtonClasses(isStorageActive, isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Database className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Storage</span>}
                </span>
                {!isCollapsed && (
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 text-stone-400 transition-transform duration-200 ${
                      storageExpanded ? "rotate-90 text-[#EA580C]" : "rotate-0"
                    }`}
                  />
                )}
              </button>

              {storageExpanded && (
                <div className="mt-2 ml-4 pl-3 border-l border-orange-200/80">
                  <span className="block px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                    Storage Option
                  </span>
                  <ul className="mt-1 space-y-1">
                    {STORAGE_OPTIONS.map((item) => {
                      const IconComp = item.icon;
                      const isActive = activeNav === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelect(item.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                              isActive
                                ? "bg-white text-[#EA580C] border border-orange-200/80 shadow-[0_4px_14px_-6px_rgba(234,88,12,0.2)]"
                                : "text-stone-600 hover:bg-white/80 hover:text-[#141210] border border-transparent"
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <IconComp
                                className={`w-4 h-4 shrink-0 ${
                                  isActive ? "text-[#EA580C]" : "text-stone-400"
                                }`}
                              />
                              <span>{item.label}</span>
                            </span>
                            {isActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {/* 4. Settings */}
            <div>
              <button
                type="button"
                onClick={() => {
                  setOpenSection(null);
                  handleSelect("settings");
                }}
                title={isCollapsed ? "Settings" : undefined}
                className={getPrimaryButtonClasses(activeNav === "settings", isCollapsed)}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Settings className="w-4 h-4 shrink-0 text-[#EA580C]" />
                  {!isCollapsed && <span className="truncate">Settings</span>}
                </span>
              </button>
            </div>
          </nav>
        </div>

        {/* Bottom Workspace Card & Actions */}
        <div
          className={`border-t border-orange-200/70 space-y-2.5 ${
            isCollapsed ? "p-2.5" : "p-4"
          }`}
        >
          {isCollapsed ? (
            <>
              <div
                title={`Admin Workspace (${userEmail})`}
                className="w-11 h-11 mx-auto rounded-xl bg-white border border-orange-100 flex items-center justify-center text-[#EA580C]"
              >
                <Megaphone className="w-4 h-4" />
              </div>

              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="hidden lg:flex w-11 h-11 mx-auto items-center justify-center rounded-xl bg-white border border-orange-200/80 hover:border-[#EA580C]/50 hover:text-[#EA580C] text-stone-600 transition-all cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <div className="rounded-xl bg-white border border-orange-100 px-3 py-2.5 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200/80 text-[#EA580C] flex items-center justify-center shrink-0">
                  <Megaphone className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#141210] truncate">
                    Admin Workspace
                  </span>
                  <span className="block text-[10px] text-stone-400 truncate">
                    {userEmail}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white border border-orange-200/80 hover:border-[#EA580C]/50 hover:text-[#EA580C] text-xs font-semibold text-stone-600 transition-all cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span>Collapse</span>
              </button>
            </>
          )}
        </div>
      </aside>
    );
  };

  return (
    <>
      {/* Desktop Static / Collapsible Sidebar */}
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">
        {renderSidebarContent(false)}
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#141210]/40 backdrop-blur-xs"
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
