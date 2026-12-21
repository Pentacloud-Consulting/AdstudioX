"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

/* Clean Custom SVG Social Icons (Facebook, Instagram, LinkedIn, TikTok, Snapchat, Google Ads) */
const FacebookIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.1H7.7v3h2.5V21h3.3z" />
  </svg>
);

const InstagramIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const LinkedInIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M6.5 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6ZM5 10h3v9.5H5V10Zm5.2 0H13v1.3h.1c.5-.9 1.7-1.6 3.2-1.6 3.1 0 3.7 2 3.7 4.7v5.1h-3v-4.5c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4v4.6h-3V10Z" />
  </svg>
);

const TikTokIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.8 4c.4 1.9 1.7 3.3 3.5 3.6v2.8a6.8 6.8 0 0 1-3.5-1.1v5.6a5.4 5.4 0 1 1-4.8-5.4v2.9a2.6 2.6 0 1 0 2 2.5V4h2.8Z" />
  </svg>
);

const SnapchatIcon = ({
  className = "w-5 h-5",
  colorful = false,
}: {
  className?: string;
  colorful?: boolean;
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 3.8 C9.2 3.8 7.5 5.65 7.5 8.45 L7.5 10.2 C6.82 10.02 6.0 10.14 5.7 10.52 C5.42 10.86 5.54 11.4 6.04 11.6 C6.48 11.8 6.95 11.98 7.2 12.2 C7.4 12.38 7.36 12.72 7.16 13.04 C6.45 14.18 5.4 15.0 4.22 15.5 C3.76 15.68 3.72 16.24 4.34 16.48 C5.0 16.74 5.65 16.86 6.08 17.1 C6.45 17.32 6.76 17.82 7.45 17.82 C8.16 17.82 8.82 17.82 9.5 18.22 C10.28 18.68 10.94 19.55 12 19.55 C13.06 19.55 13.72 18.68 14.5 18.22 C15.18 17.82 15.84 17.82 16.55 17.82 C17.24 17.82 17.55 17.32 17.92 17.1 C18.35 16.86 19.0 16.74 19.66 16.48 C20.28 16.24 20.24 15.68 19.78 15.5 C18.6 15.0 17.55 14.18 16.84 13.04 C16.64 12.72 16.6 12.38 16.8 12.2 C17.05 11.98 17.52 11.8 17.96 11.6 C18.46 11.4 18.58 10.86 18.3 10.52 C18.0 10.14 17.18 10.02 16.5 10.2 L16.5 8.45 C16.5 5.65 14.8 3.8 12 3.8 Z"
      fill={colorful ? "#FFFC00" : "none"}
      stroke={colorful ? "#141210" : "currentColor"}
      strokeWidth={colorful ? "1.5" : "1.8"}
      strokeLinejoin="round"
    />
  </svg>
);

const GoogleAdsIcon = ({
  className = "w-5 h-5",
  colorful = false,
}: {
  className?: string;
  colorful?: boolean;
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M4.3 16.8 L10.25 6.35 C10.8 5.38 12.05 5.05 13.02 5.6 C14.0 6.15 14.32 7.4 13.77 8.37 L7.82 18.82 C7.27 19.79 6.02 20.12 5.05 19.57 C4.08 19.02 3.75 17.77 4.3 16.8 Z"
      fill={colorful ? "#FBBC04" : "currentColor"}
      opacity={colorful ? 1 : 0.9}
    />
    <path
      d="M14.0 6.35 L19.95 16.8 C20.5 17.77 20.17 19.02 19.2 19.57 C18.23 20.12 16.98 19.79 16.43 18.82 L10.48 8.37 C9.93 7.4 10.25 6.15 11.22 5.6 C12.2 5.05 13.45 5.38 14.0 6.35 Z"
      fill={colorful ? "#4285F4" : "currentColor"}
      opacity={colorful ? 1 : 0.65}
    />
    <circle cx="6.1" cy="17.8" r="2.25" fill={colorful ? "#34A853" : "currentColor"} />
  </svg>
);

const MINI_SOCIAL_ICONS = [
  { name: "Facebook", Icon: FacebookIcon },
  { name: "Instagram", Icon: InstagramIcon },
  { name: "LinkedIn", Icon: LinkedInIcon },
  { name: "TikTok", Icon: TikTokIcon },
  { name: "Snapchat", Icon: SnapchatIcon },
  { name: "Google Ads", Icon: GoogleAdsIcon },
];

const GRID_COLS = 11;
const GRID_ROWS = 5;
const TOTAL_CELLS = GRID_COLS * GRID_ROWS;

export default function SocialMediaConnect({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const [boxSize, setBoxSize] = useState({ width: 760, height: 290 });

  useEffect(() => {
    const updateSize = () => {
      if (boxRef.current) {
        setBoxSize({
          width: boxRef.current.clientWidth,
          height: boxRef.current.clientHeight,
        });
      }
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [embedded]);

  useEffect(() => {
    if (embedded) return;
    gsap.registerPlugin(ScrollTrigger);
    const el = sectionRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      gsap.from(".connect-reveal", {
        scrollTrigger: {
          trigger: el,
          start: "top 85%",
          toggleActions: "play none none none",
        },
        y: 28,
        opacity: 0,
        stagger: 0.1,
        duration: 0.8,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      // Animate inner .connect-node wrappers (outer anchors handle -50%/-50% wire centering so GSAP never conflicts with Tailwind v4 translate)
      gsap.from(".connect-node", {
        scrollTrigger: {
          trigger: el,
          start: "top 82%",
          toggleActions: "play none none none",
        },
        y: 20,
        scale: 0.88,
        opacity: 0,
        stagger: {
          amount: 0.3,
          from: "center",
        },
        duration: 0.7,
        ease: "back.out(1.4)",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, [embedded]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  return (
    <section
      id="connect"
      ref={sectionRef}
      className={
        embedded
          ? "relative w-full bg-transparent pt-20 sm:pt-24 pb-4 px-4 sm:px-8 font-sans overflow-visible"
          : "relative w-full bg-white py-12 sm:py-16 px-4 sm:px-8 border-t border-orange-100 font-sans overflow-hidden"
      }
    >
      <style>{`
        @keyframes trace-pulse-left {
          0% { stroke-dashoffset: 180; opacity: 0.25; }
          50% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 0.25; }
        }
      `}</style>

      <div className="max-w-5xl mx-auto flex flex-col items-center">
        {/* Main Centered Headline */}
        <h2
          className={`connect-reveal text-center font-semibold tracking-[-0.03em] text-[#141210] leading-[1.08] max-w-xl ${
            embedded
              ? "text-2xl sm:text-3xl lg:text-[38px] mb-2 sm:mb-3"
              : "text-3xl sm:text-5xl mb-5 sm:mb-6"
          }`}
        >
          Connect with all channels
          <span className="block bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] bg-clip-text text-transparent mt-0.5">
            for unified impact
          </span>
        </h2>

        {/* ============================================================
            STEPPED PLATFORM ARCH + INTERACTIVE SOCIAL GRID BOX
           ============================================================ */}
        <div
          className={`connect-reveal relative w-full max-w-[780px] ${
            embedded ? "mt-1 sm:mt-2 pb-6 sm:scale-[0.88] lg:scale-[0.92] origin-top" : "mt-3 sm:mt-4 pb-4"
          }`}
        >
          {/* Desktop Stepped SVG Border & Circuit Connections (replaces top card border so lines flow seamlessly through every card) */}
          <div className="hidden sm:block relative w-full h-[118px] pointer-events-none select-none">
            <svg
              aria-hidden="true"
              viewBox="0 0 780 118"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full overflow-visible z-10"
            >
              {/* Main Continuous Rounded Stepped Top Rim */}
              <path
                d="M 0.6 118 A 26 26 0 0 1 26.6 92 L 126 92 Q 138 92 138 80 L 138 78 Q 138 68 148 68 L 224 68 Q 236 68 236 58 L 236 56 Q 236 46 246 46 L 324 46 Q 334 46 334 36 L 334 32 Q 334 22 344 22 L 436 22 Q 446 22 446 32 L 446 36 Q 446 46 456 46 L 534 46 Q 544 46 544 56 L 544 58 Q 544 68 554 68 L 630 68 Q 642 68 642 78 L 642 80 Q 642 92 654 92 L 753.4 92 A 26 26 0 0 1 779.4 118"
                fill="none"
                stroke="#FED7AA"
                strokeWidth="1.25"
              />

              {/* Animated Orange Pulses Traveling Left -> Center & Right -> Center */}
              <path
                d="M 26.6 92 L 126 92 Q 138 92 138 80 L 138 78 Q 138 68 148 68 L 224 68 Q 236 68 236 58 L 236 56 Q 236 46 246 46 L 324 46 Q 334 46 334 36 L 334 32 Q 334 22 344 22 L 365 22"
                fill="none"
                stroke="#EA580C"
                strokeWidth="1.75"
                strokeDasharray="18 240"
                strokeLinecap="round"
                style={{ animation: "trace-pulse-left 3.2s linear infinite" }}
              />
              <path
                d="M 753.4 92 L 654 92 Q 642 92 642 80 L 642 78 Q 642 68 630 68 L 554 68 Q 544 68 544 58 L 544 56 Q 544 46 534 46 L 456 46 Q 446 46 446 36 L 446 32 Q 446 22 436 22 L 415 22"
                fill="none"
                stroke="#EA580C"
                strokeWidth="1.75"
                strokeDasharray="18 240"
                strokeLinecap="round"
                style={{ animation: "trace-pulse-left 3.2s linear 1.2s infinite" }}
              />

              {/* Clean Circuit Junction Nodes along Steps */}
              <circle cx="138" cy="79" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="236" cy="57" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="334" cy="34" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="446" cy="34" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="544" cy="57" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="642" cy="79" r="2.6" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
            </svg>

            {/* 7 Stepped Platform Cards Centered On Their Wire Levels (FB, Instagram, LinkedIn + X + TikTok, Snapchat, Google Ads) */}
            {/* 1. FB (y=92) */}
            <div
              style={{ left: "11.2%", top: "92px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="FB"
                  className="group w-12 h-12 rounded-2xl bg-white border border-orange-200/85 shadow-[0_10px_28px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <FacebookIcon className="w-5 h-5 text-[#1877F2] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 2. Instagram (y=68) */}
            <div
              style={{ left: "24.1%", top: "68px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="Instagram"
                  className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <InstagramIcon className="w-5 h-5 text-[#E4405F] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 3. LinkedIn (y=46) */}
            <div
              style={{ left: "36.7%", top: "46px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="LinkedIn"
                  className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <LinkedInIcon className="w-5 h-5 text-[#0A66C2] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 4. Center Core Hub: adstudioX (y=22) */}
            <div
              style={{ left: "50%", top: "22px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group relative w-[74px] h-[74px] rounded-[20px] bg-white border border-orange-300/90 shadow-[0_18px_42px_-10px_rgba(234,88,12,0.22)] hover:scale-105 transition-all duration-300 flex items-center justify-center">
                  <span className="absolute inset-1.5 rounded-2xl bg-gradient-to-br from-orange-50 to-white pointer-events-none" />
                  <span className="relative z-10 text-2xl sm:text-[28px] font-extrabold tracking-[-0.04em] leading-none">
                    <span className="text-[#141210]">a</span>
                    <span className="text-[#EA580C]">X</span>
                  </span>
                </div>
              </div>
            </div>

            {/* 5. TikTok (y=46) */}
            <div
              style={{ left: "63.3%", top: "46px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="TikTok"
                  className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <TikTokIcon className="w-5 h-5 text-[#141210] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 6. Snapchat (y=68) */}
            <div
              style={{ left: "75.9%", top: "68px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="Snapchat"
                  className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <SnapchatIcon colorful className="w-6 h-6 group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 7. Google Ads (y=92) */}
            <div
              style={{ left: "88.8%", top: "92px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div
                  title="Google Ads"
                  className="group w-12 h-12 rounded-2xl bg-white border border-orange-200/85 shadow-[0_10px_28px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center"
                >
                  <GoogleAdsIcon colorful className="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile 6-Icon Compact Arch (< 640px) */}
          <div className="sm:hidden relative z-20 flex items-center justify-center gap-1.5 -mb-6">
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center">
              <FacebookIcon className="w-4 h-4 text-[#1877F2]" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-1">
              <InstagramIcon className="w-4 h-4 text-[#E4405F]" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-2">
              <LinkedInIcon className="w-4 h-4 text-[#0A66C2]" />
            </div>
            <div className="w-11 h-11 rounded-2xl bg-white border border-orange-300 shadow-md flex items-center justify-center -translate-y-3">
              <span className="text-base font-extrabold tracking-[-0.04em] leading-none">
                <span className="text-[#141210]">a</span>
                <span className="text-[#EA580C]">X</span>
              </span>
            </div>
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-2">
              <TikTokIcon className="w-4 h-4 text-[#141210]" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-1">
              <SnapchatIcon colorful className="w-4 h-4" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center">
              <GoogleAdsIcon colorful className="w-4 h-4" />
            </div>
          </div>

          {/* Main Rounded Container Card (border-t on mobile only; desktop seamless top rim sits above) */}
          <div
            ref={boxRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setMousePos(null)}
            className="relative w-full rounded-[28px] sm:rounded-t-none sm:rounded-b-[28px] bg-white border sm:border-t-0 border-orange-200/85 shadow-[0_24px_60px_-24px_rgba(234,88,12,0.12)] pt-14 sm:pt-10 pb-14 sm:pb-16 px-6 flex flex-col items-center justify-center overflow-visible"
          >
            {/* Interactive Background Mosaic Grid of Small Social Icon Boxes */}
            <div
              aria-hidden="true"
              className="absolute inset-2 rounded-[22px] overflow-hidden grid grid-cols-7 sm:grid-cols-11 gap-2 p-2 pointer-events-none"
              style={{
                maskImage:
                  "radial-gradient(ellipse at center, black 65%, rgba(0, 0, 0, 0.35) 92%, transparent 100%)",
                WebkitMaskImage:
                  "radial-gradient(ellipse at center, black 65%, rgba(0, 0, 0, 0.35) 92%, transparent 100%)",
              }}
            >
              {Array.from({ length: TOTAL_CELLS }).map((_, idx) => {
                const iconEntry = MINI_SOCIAL_ICONS[idx % MINI_SOCIAL_ICONS.length];
                const IconComp = iconEntry.Icon;

                // Estimate grid cell center to smoothly reveal icons near cursor
                const col = idx % GRID_COLS;
                const row = Math.floor(idx / GRID_COLS);
                const cellX = ((col + 0.5) / GRID_COLS) * boxSize.width;
                const cellY = ((row + 0.5) / GRID_ROWS) * boxSize.height;

                let proximity = 0;
                if (mousePos) {
                  const dx = mousePos.x - cellX;
                  const dy = mousePos.y - cellY;
                  const dist = Math.hypot(dx, dy);
                  const radius = 155;
                  proximity = Math.max(0, 1 - dist / radius);
                }

                const isLit = proximity > 0.08;

                return (
                  <div
                    key={idx}
                    className="aspect-square rounded-xl border flex items-center justify-center transition-all duration-300 ease-out"
                    style={{
                      backgroundColor: isLit
                        ? `rgba(255, 237, 213, ${0.65 + proximity * 0.35})`
                        : "rgba(255, 247, 237, 0.65)",
                      borderColor: isLit
                        ? `rgba(234, 88, 12, ${0.32 + proximity * 0.55})`
                        : "rgba(251, 146, 60, 0.24)",
                      transform: isLit ? `scale(${1 + proximity * 0.06})` : "scale(1)",
                    }}
                  >
                    <span
                      className="transition-all duration-300 ease-out"
                      style={{
                        opacity: isLit ? 0.45 + proximity * 0.55 : 0.22,
                        color: "#EA580C",
                        transform: isLit ? `scale(${0.9 + proximity * 0.2})` : "scale(0.85)",
                      }}
                    >
                      <IconComp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Clean Soft White Center Halo so Copy & CTA Stay Razor-Sharp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[28px] bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.95)_20%,rgba(255,255,255,0.65)_45%,rgba(255,255,255,0)_72%)]"
            />

            {/* Centered Card Typography & Action */}
            <div className="relative z-10 text-center max-w-md mx-auto">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#141210] leading-snug mb-2">
                All Channels,{" "}
                <span className="text-[#EA580C]">Smoothly Synced</span>
              </h3>

              <p className="text-xs sm:text-sm text-stone-500 font-normal leading-relaxed max-w-xs mx-auto mb-6">
                Move across every feed seamlessly across FB, Instagram, LinkedIn, TikTok, Snapchat &amp; Google Ads unified in one place.
              </p>

              <ShimmerButton
                onClick={() =>
                  (
                    document.querySelector("#services") ??
                    document.querySelector("#testimonials")
                  )?.scrollIntoView({ behavior: "smooth" })
                }
              >
                Explore Integrations
              </ShimmerButton>
            </div>

            {/* Bottom Straddling Specular "CONNECTED" Status Pill */}
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 z-20">
              <span className="relative inline-flex items-center gap-2.5 px-5 py-1.5 rounded-full bg-gradient-to-b from-[#F97316] to-[#EA580C] text-white text-[10px] font-semibold tracking-[0.22em] uppercase border border-orange-300/60 ring-4 ring-white shadow-[0_12px_28px_-6px_rgba(234,88,12,0.45),inset_0_1px_0_rgba(255,255,255,0.38)] overflow-hidden">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
                />
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-white shadow-[0_0_6px_rgba(255,255,255,0.95)]" />
                </span>
                <span>Connected</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
