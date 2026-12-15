"use client";

import React from "react";
import { Layers } from "lucide-react";

export type ActiveChannelFilter =
  | "all"
  | "facebook"
  | "instagram"
  | "linkedin";

export interface ChannelConnectionFlags {
  facebook?: boolean;
  instagram?: boolean;
  linkedin?: boolean;
}

interface ChannelTabBarProps {
  value: ActiveChannelFilter;
  onChange: (channel: ActiveChannelFilter) => void;
  connected?: ChannelConnectionFlags;
  className?: string;
}

function FacebookMiniIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#1877F2" />
      <path
        d="M15.4 12.8l.45-2.85H13.1V8.1c0-.78.38-1.54 1.6-1.54h1.24V4.13S14.81 3.9 13.73 3.9c-2.25 0-3.72 1.36-3.72 3.83v2.22H7.5v2.85h2.51V20.1h3.09v-7.3h2.3z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function InstagramMiniIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="ig-tab-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FD5949" />
          <stop offset="45%" stopColor="#D6249F" />
          <stop offset="100%" stopColor="#285AEB" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="5" fill="url(#ig-tab-grad)" />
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
      <circle
        cx="12"
        cy="12"
        r="3.1"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.75"
      />
      <circle cx="16.1" cy="7.9" r="0.95" fill="#FFFFFF" />
    </svg>
  );
}

function LinkedInMiniIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#0A66C2" />
      <path
        d="M7.65 9.65a1.45 1.45 0 1 1 0-2.9 1.45 1.45 0 0 1 0 2.9ZM6.4 10.9h2.5v7.6H6.4v-7.6Zm4.1 0h2.4v1.05h.04c.34-.64 1.17-1.31 2.4-1.31 2.56 0 3.04 1.68 3.04 3.87v3.99h-2.5v-3.54c0-.84-.02-1.93-1.18-1.93-1.18 0-1.36.92-1.36 1.87v3.6H10.5v-7.6Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

const CHANNEL_TABS: Array<{
  id: ActiveChannelFilter;
  label: string;
}> = [
  { id: "all", label: "All Channels" },
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
  { id: "linkedin", label: "LinkedIn" },
];

export default function ChannelTabBar({
  value,
  onChange,
  connected,
  className = "",
}: ChannelTabBarProps) {
  const isConnected = (id: ActiveChannelFilter): boolean => {
    if (!connected) return false;
    if (id === "all") {
      return Boolean(
        connected.facebook || connected.instagram || connected.linkedin
      );
    }
    return Boolean(connected[id]);
  };

  return (
    <div
      role="tablist"
      aria-label="Filter by social channel"
      className={`inline-flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFF9F4] border border-orange-200/80 p-1.5 ${className}`}
    >
      {CHANNEL_TABS.map((tab) => {
        const active = value === tab.id;
        const online = isConnected(tab.id);
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              active
                ? "bg-white text-[#EA580C] border border-orange-200/90 shadow-[0_6px_16px_-8px_rgba(234,88,12,0.35)]"
                : "text-stone-600 hover:text-[#141210] hover:bg-white/70 border border-transparent"
            }`}
          >
            {tab.id === "all" && (
              <Layers
                className={`w-3.5 h-3.5 shrink-0 ${
                  active ? "text-[#EA580C]" : "text-stone-400"
                }`}
              />
            )}
            {tab.id === "facebook" && <FacebookMiniIcon />}
            {tab.id === "instagram" && <InstagramMiniIcon />}
            {tab.id === "linkedin" && <LinkedInMiniIcon />}

            <span>{tab.label}</span>

            {online && (
              <span
                title={`${tab.label} connected`}
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

