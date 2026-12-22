"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

const PLATFORMS = [
  {
    id: "fb",
    label: "Facebook",
    detail: "Pages, Reels & Audience Sync",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path
          d="M14.2 13.2l.48-3.05H11.8V8.17c0-.83.41-1.65 1.72-1.65h1.33V3.92S13.64 3.7 12.48 3.7c-2.41 0-3.98 1.46-3.98 4.1v2.35H5.8v3.05h2.7V20.5h3.3v-7.3h2.4z"
          fill="#1877F2"
        />
      </svg>
    ),
  },
  {
    id: "instagram",
    label: "Instagram",
    detail: "Reels, Stories & Live Insights",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <defs>
          <linearGradient id="ig-dock-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FD5949" />
            <stop offset="50%" stopColor="#D6249F" />
            <stop offset="100%" stopColor="#285AEB" />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="5.2"
          fill="none"
          stroke="url(#ig-dock-grad)"
          strokeWidth="2"
        />
        <circle cx="12" cy="12" r="4" fill="none" stroke="url(#ig-dock-grad)" strokeWidth="2" />
        <circle cx="17.2" cy="6.8" r="1.2" fill="url(#ig-dock-grad)" />
      </svg>
    ),
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    detail: "Company Pages & Matched Audiences",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path
          d="M6.9 8.9a1.85 1.85 0 1 1 0-3.7 1.85 1.85 0 0 1 0 3.7ZM5.3 10.4h3.2v9.8H5.3v-9.8Zm5.2 0h3.05v1.35h.05c.43-.82 1.49-1.68 3.06-1.68 3.27 0 3.88 2.15 3.88 4.95v5.18h-3.2v-4.59c0-1.1-.02-2.51-1.53-2.51-1.53 0-1.76 1.2-1.76 2.43v4.67H10.5v-9.8Z"
          fill="#0A66C2"
        />
      </svg>
    ),
  },
  {
    id: "tiktok",
    label: "TikTok",
    detail: "Creator Drops & Retention Hooks",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path
          d="M16.2 4c.42 1.9 1.72 3.3 3.6 3.6v2.75a6.8 6.8 0 0 1-3.6-1.1v5.45a5.45 5.45 0 1 1-4.85-5.4v2.85a2.6 2.6 0 1 0 2.05 2.52V4h2.8Z"
          transform="translate(-0.45 -0.35)"
          fill="#25F4EE"
        />
        <path
          d="M16.2 4c.42 1.9 1.72 3.3 3.6 3.6v2.75a6.8 6.8 0 0 1-3.6-1.1v5.45a5.45 5.45 0 1 1-4.85-5.4v2.85a2.6 2.6 0 1 0 2.05 2.52V4h2.8Z"
          transform="translate(0.45 0.35)"
          fill="#FE2C55"
        />
        <path
          d="M16.2 4c.42 1.9 1.72 3.3 3.6 3.6v2.75a6.8 6.8 0 0 1-3.6-1.1v5.45a5.45 5.45 0 1 1-4.85-5.4v2.85a2.6 2.6 0 1 0 2.05 2.52V4h2.8Z"
          fill="#141210"
        />
      </svg>
    ),
  },
  {
    id: "snapchat",
    label: "Snapchat",
    detail: "Vertical Stories & Ad Delivery",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path
          d="M12 4.1 C9.3 4.1 7.7 5.9 7.7 8.6 L7.7 10.3 C7.05 10.12 6.25 10.24 5.95 10.6 C5.68 10.92 5.8 11.44 6.28 11.64 C6.7 11.82 7.16 12.0 7.4 12.22 C7.6 12.4 7.56 12.72 7.36 13.04 C6.68 14.12 5.65 14.92 4.5 15.4 C4.06 15.58 4.02 16.12 4.62 16.36 C5.26 16.6 5.9 16.72 6.3 16.96 C6.66 17.16 6.96 17.64 7.62 17.64 C8.3 17.64 8.94 17.64 9.6 18.04 C10.34 18.48 10.98 19.32 12 19.32 C13.02 19.32 13.66 18.48 14.4 18.04 C15.06 17.64 15.7 17.64 16.38 17.64 C17.04 17.64 17.34 17.16 17.7 16.96 C18.1 16.72 18.74 16.6 19.38 16.36 C19.98 16.12 19.94 15.58 19.5 15.4 C18.35 14.92 17.32 14.12 16.64 13.04 C16.44 12.72 16.4 12.4 16.6 12.22 C16.84 12.0 17.3 11.82 17.72 11.64 C18.2 11.44 18.32 10.92 18.05 10.6 C17.75 10.24 16.95 10.12 16.3 10.3 L16.3 8.6 C16.3 5.9 14.7 4.1 12 4.1 Z"
          fill="#FFFC00"
          stroke="#141210"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: "google-ads",
    label: "Google Ads",
    detail: "Search, Shorts & ROAS Attribution",
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <path
          d="M4.3 16.8 L10.25 6.35 C10.8 5.38 12.05 5.05 13.02 5.6 C14.0 6.15 14.32 7.4 13.77 8.37 L7.82 18.82 C7.27 19.79 6.02 20.12 5.05 19.57 C4.08 19.02 3.75 17.77 4.3 16.8 Z"
          fill="#FBBC04"
        />
        <path
          d="M14.0 6.35 L19.95 16.8 C20.5 17.77 20.17 19.02 19.2 19.57 C18.23 20.12 16.98 19.79 16.43 18.82 L10.48 8.37 C9.93 7.4 10.25 6.15 11.22 5.6 C12.2 5.05 13.45 5.38 14.0 6.35 Z"
          fill="#4285F4"
        />
        <circle cx="6.1" cy="17.8" r="2.25" fill="#34A853" />
      </svg>
    ),
  },
];

export default function HeroSocialPlatforms() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % PLATFORMS.length);
    }, 1700);
    return () => window.clearInterval(timer);
  }, []);

  const currentIdx = hoveredIdx !== null ? hoveredIdx : activeIdx;
  const activePlatform = PLATFORMS[currentIdx];

  const scrollToConnect = () => {
    if (window.__adstudioxLenis) {
      window.__adstudioxLenis.scrollTo("#connect", { duration: 1.3 });
    } else {
      document.querySelector("#connect")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="w-full max-w-[420px] flex flex-col items-center text-center">
      {/* Subtle Tagline */}
      <p className="text-xs sm:text-[13px] font-medium text-stone-500 tracking-tight mb-4">
        Publish, monitor &amp; scale across every connected channel.
      </p>

      {/* Single Clean Horizontal Row of 6 Icon Tiles with Hairline Circuit Connector */}
      <div className="relative flex items-center justify-center gap-3 sm:gap-3.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-4 right-4 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-transparent via-orange-200 to-transparent"
        />

        {PLATFORMS.map((platform, idx) => {
          const isFocused = currentIdx === idx;
          return (
            <motion.button
              key={platform.id}
              type="button"
              onClick={scrollToConnect}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              aria-label={platform.label}
              animate={{
                y: isFocused ? -5 : 0,
                scale: isFocused ? 1.08 : 1,
              }}
              transition={{
                type: "spring",
                stiffness: 380,
                damping: 22,
              }}
              className={`relative z-10 w-11 h-11 rounded-2xl flex items-center justify-center border transition-colors duration-200 cursor-pointer ${
                isFocused
                  ? "bg-white border-[#EA580C]/65 shadow-[0_14px_28px_-8px_rgba(234,88,12,0.28)]"
                  : "bg-[#FFFDF9] border-orange-200/75 shadow-[0_6px_18px_-8px_rgba(20,18,16,0.08)] hover:bg-white hover:border-[#EA580C]/45"
              }`}
            >
              {platform.icon}
            </motion.button>
          );
        })}
      </div>

      {/* Smooth Animated Active Platform Caption */}
      <div className="h-6 mt-3.5 flex items-center justify-center overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activePlatform.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="text-xs font-medium text-stone-500 flex items-center gap-1.5"
          >
            <span className="font-semibold text-[#EA580C]">{activePlatform.label}</span>
            <span className="text-stone-300">·</span>
            <span>{activePlatform.detail}</span>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
