"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  MessageCircle,
  Search,
} from "lucide-react";

interface LiveInboxAlert {
  id: string;
  participantName: string;
  platform: "facebook" | "instagram";
  channelType: "comment" | "dm";
  externalPostId?: string;
  lastMessageText: string;
  unreadCount: number;
}

interface TopBarProps {
  breadcrumb: string[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenMobileMenu: () => void;
  userName: string;
  userEmail: string;
  onLogout: () => void;
  onOpenNotifications?: () => void;
}

const NOTIFICATIONS = [
  {
    title: "Zero-Retention BYOS Mode Ready",
    time: "Active",
    detail: "Connect MongoDB, AWS, GCP, or Google Drive under Storage.",
  },
  {
    title: "Social Reporting Telemetry",
    time: "Today",
    detail: "Meta v27.0 and LinkedIn metrics aggregated cleanly.",
  },
];

export default function TopBar({
  breadcrumb,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  userName,
  userEmail,
  onLogout,
  onOpenNotifications,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);
  const [unreadInboxAlerts, setUnreadInboxAlerts] = useState<LiveInboxAlert[]>(
    []
  );
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rightActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const loadAlerts = () => {
      fetch("/api/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { unreadCount?: number } | null) => {
          if (!active || !data) return;
          if (typeof data.unreadCount === "number") {
            setUnreadInboxCount(data.unreadCount);
          }
        })
        .catch(() => {});
      fetch("/api/integrations/meta/inbox?unreadOnly=1", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              counts?: { totalUnread?: number };
              threads?: LiveInboxAlert[];
            } | null
          ) => {
            if (!active || !data) return;
            setUnreadInboxAlerts((data.threads || []).slice(0, 4));
          }
        )
        .catch(() => {});
    };
    loadAlerts();
    const timer = setInterval(loadAlerts, 30000);
    window.addEventListener("adstudiox:inbox-changed", loadAlerts);
    window.addEventListener("adstudiox:notifications-changed", loadAlerts);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("adstudiox:inbox-changed", loadAlerts);
      window.removeEventListener("adstudiox:notifications-changed", loadAlerts);
    };
  }, []);

  // Cmd/Ctrl + K focuses quick search
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        rightActionsRef.current &&
        !rightActionsRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-orange-200/70 px-4 sm:px-7 py-3.5 font-sans">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-xl border border-orange-200/80 bg-[#FFF9F4] text-[#141210] hover:text-[#EA580C] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs sm:text-[13px] truncate"
          >
            <span className="hidden sm:inline text-stone-400 font-medium">
              Workspace
            </span>
            <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-stone-300 shrink-0" />
            <span className="hidden sm:inline text-stone-500 font-medium">
              adstudioX
            </span>
            {breadcrumb.map((part, idx) => {
              const isLast = idx === breadcrumb.length - 1;
              return (
                <React.Fragment key={part}>
                  <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-stone-300 shrink-0" />
                  <span
                    className={
                      isLast
                        ? "font-semibold text-[#141210]"
                        : "text-stone-500 font-medium"
                    }
                  >
                    {part}
                  </span>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* Right: Quick Search + Notification Bell + Admin Avatar */}
        <div
          ref={rightActionsRef}
          className="relative flex items-center gap-2.5 sm:gap-3"
        >
          {/* Search Input (Image 4 Style) */}
          <div className="relative hidden md:flex items-center">
            <Search className="w-3.5 h-3.5 text-stone-400 pointer-events-none absolute left-3" />
            <input
              ref={searchInputRef}
              type="search"
              name="dashboard-search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search channels, metrics..."
              className="w-56 lg:w-64 rounded-xl bg-[#FFFBF7] border border-orange-200/75 focus:border-[#EA580C] focus:bg-white pl-8 pr-12 py-1.5 text-xs text-[#141210] placeholder:text-stone-400 outline-none transition-all"
            />
            <span className="pointer-events-none absolute right-2 px-1.5 py-0.5 rounded-md bg-white border border-orange-200/70 text-[10px] font-medium text-stone-400">
              ⌘K
            </span>
          </div>

          {/* Notification Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                if (onOpenNotifications) {
                  setNotifOpen(false);
                  onOpenNotifications();
                } else {
                  setNotifOpen((prev) => !prev);
                }
              }}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-xl bg-[#FFFBF7] border border-orange-200/80 hover:border-[#EA580C] flex items-center justify-center text-stone-600 hover:text-[#EA580C] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadInboxCount > 0 ? (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadInboxCount > 99 ? "99+" : unreadInboxCount}
                </span>
              ) : (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-orange-200/85 shadow-[0_20px_50px_-16px_rgba(234,88,12,0.2)] p-3 z-40">
                <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-orange-100">
                  <span className="text-xs font-semibold text-[#141210]">
                    Studio Updates
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#EA580C]">
                    Live
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {unreadInboxAlerts.length > 0 && (
                    <div className="space-y-1.5 pb-1">
                      {unreadInboxAlerts.map((item) => {
                        const tabParam =
                          item.platform === "instagram" ? "instagram" : "fb";
                        const targetHref =
                          item.channelType === "comment" && item.externalPostId
                            ? `/dashboard?tab=${tabParam}&postId=${encodeURIComponent(
                                item.externalPostId
                              )}`
                            : `/dashboard?tab=${tabParam}&messages=1`;
                        return (
                          <Link
                            key={item.id}
                            href={targetHref}
                            onClick={() => setNotifOpen(false)}
                            className="block rounded-xl bg-[#FFF3E8] border border-orange-200/80 p-2.5 hover:border-[#EA580C] transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#141210] truncate">
                                <MessageCircle className="w-3 h-3 text-[#EA580C] shrink-0" />
                                <span className="truncate">
                                  {item.participantName}
                                </span>
                              </span>
                              <span className="text-[10px] font-bold text-[#EA580C] uppercase shrink-0">
                                {item.platform === "instagram" ? "IG" : "FB"}{" "}
                                {item.channelType}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-600 mt-1 truncate">
                              {item.lastMessageText || "New customer activity"}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                  {NOTIFICATIONS.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl bg-[#FFF9F4] border border-orange-100 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141210]">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-[#EA580C] font-medium">
                          {item.time}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1 leading-snug">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Admin Avatar Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-label="Account menu"
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200/80 hover:border-[#EA580C] transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white text-xs font-bold flex items-center justify-center shadow-xs">
                {userName.charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-[#141210]">
                {userName}
              </span>
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-orange-200/85 shadow-[0_20px_50px_-16px_rgba(234,88,12,0.2)] p-2 z-40">
                <div className="px-3 py-2 border-b border-orange-100 mb-1">
                  <span className="block text-xs font-semibold text-[#141210]">
                    {userName}
                  </span>
                  <span className="block text-[11px] text-stone-500 truncate mt-0.5">
                    {userEmail}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
