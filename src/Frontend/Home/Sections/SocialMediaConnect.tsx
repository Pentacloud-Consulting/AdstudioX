"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

/* Clean Custom SVG Social Icons (Facebook, Instagram, WhatsApp, YouTube, LinkedIn, TikTok, X) */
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

const WhatsAppIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M20.5 11.8a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 20.5 11.8Z" />
    <path d="M9.4 9.2c.2-.4.5-.4.7-.4h.6c.2 0 .4.1.5.4l.6 1.4c.1.2.1.4 0 .6l-.4.5c-.1.2-.1.3 0 .5.4.7 1 1.3 1.7 1.7.2.1.4.1.5 0l.6-.4c.2-.1.4-.1.6 0l1.4.6c.3.1.4.3.4.5v.6c0 .2 0 .5-.4.7-.6.3-1.6.4-2.8-.1-1.4-.6-2.9-2.1-3.5-3.5-.5-1.2-.4-2.2-.1-2.8Z" fill="currentColor" stroke="none" />
  </svg>
);

const YouTubeIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C2 8.9 2 12 2 12s0 3.1.4 4.8a2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8ZM10 15.2V8.8l5.4 3.2L10 15.2Z" />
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

const XBrandIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M18.3 3.5h2.9l-6.3 7.2L22.3 20.5h-5.8l-4.5-5.9-5.2 5.9H3.9l6.7-7.7L3.5 3.5h6l4.1 5.4 4.7-5.4Zm-1 15.3h1.6L8.6 5.1H6.9l10.4 13.7Z" />
  </svg>
);

const MINI_SOCIAL_ICONS = [
  { name: "Facebook", Icon: FacebookIcon },
  { name: "Instagram", Icon: InstagramIcon },
  { name: "WhatsApp", Icon: WhatsAppIcon },
  { name: "YouTube", Icon: YouTubeIcon },
  { name: "LinkedIn", Icon: LinkedInIcon },
  { name: "TikTok", Icon: TikTokIcon },
  { name: "X", Icon: XBrandIcon },
];

const GRID_COLS = 11;
const GRID_ROWS = 5;
const TOTAL_CELLS = GRID_COLS * GRID_ROWS;

export default function SocialMediaConnect() {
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
  }, []);

  useEffect(() => {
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
  }, []);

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
      className="relative w-full bg-white py-12 sm:py-16 px-4 sm:px-8 border-t border-orange-100 font-sans overflow-hidden"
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
        <h2 className="connect-reveal text-center text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#141210] leading-[1.12] max-w-xl mb-5 sm:mb-6">
          Connect with all channels
          <span className="block bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] bg-clip-text text-transparent mt-1">
            for unified impact
          </span>
        </h2>

        {/* ============================================================
            STEPPED PLATFORM ARCH + INTERACTIVE SOCIAL GRID BOX
           ============================================================ */}
        <div className="connect-reveal relative w-full max-w-[780px] mt-3 sm:mt-4 pb-4">
          {/* Desktop Stepped SVG Border & Circuit Connections (replaces top card border so lines flow seamlessly through every card) */}
          <div className="hidden sm:block relative w-full h-[100px] pointer-events-none select-none">
            <svg
              aria-hidden="true"
              viewBox="0 0 780 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full overflow-visible z-10"
            >
              {/* Main Continuous Rounded Stepped Top Rim */}
              <path
                d="M 0.6 100 A 28 28 0 0 1 28.6 72 L 164 72 Q 176 72 176 60 L 176 56 Q 176 44 188 44 L 284 44 Q 296 44 296 32 L 296 32 Q 296 20 308 20 L 472 20 Q 484 20 484 32 L 484 32 Q 484 44 496 44 L 592 44 Q 604 44 604 56 L 604 60 Q 604 72 616 72 L 751.4 72 A 28 28 0 0 1 779.4 100"
                fill="none"
                stroke="#FED7AA"
                strokeWidth="1.25"
              />

              {/* Animated Orange Pulses Traveling Left -> Center & Right -> Center */}
              <path
                d="M 28.6 72 L 164 72 Q 176 72 176 60 L 176 56 Q 176 44 188 44 L 284 44 Q 296 44 296 32 Q 296 20 308 20 L 350 20"
                fill="none"
                stroke="#EA580C"
                strokeWidth="1.75"
                strokeDasharray="18 220"
                strokeLinecap="round"
                style={{ animation: "trace-pulse-left 3.2s linear infinite" }}
              />
              <path
                d="M 751.4 72 L 616 72 Q 604 72 604 60 L 604 56 Q 604 44 592 44 L 496 44 Q 484 44 484 32 Q 484 20 472 20 L 430 20"
                fill="none"
                stroke="#EA580C"
                strokeWidth="1.75"
                strokeDasharray="18 220"
                strokeLinecap="round"
                style={{ animation: "trace-pulse-left 3.2s linear 1.2s infinite" }}
              />

              {/* Clean Circuit Junction Nodes along Steps */}
              <circle cx="176" cy="58" r="2.8" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="296" cy="32" r="2.8" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="484" cy="32" r="2.8" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
              <circle cx="604" cy="58" r="2.8" fill="#FFFFFF" stroke="#FDBA74" strokeWidth="1.4" />
            </svg>

            {/* 5 Stepped Platform Cards Centered On Their Wire Levels
                Outer div: exact -50%/-50% wire centering (untouched by GSAP)
                Middle .connect-node div: GSAP entrance animation only (no CSS transition)
                Inner div: CSS hover lift & border transition */}
            {/* 1. Facebook (y=72) */}
            <div
              style={{ left: "16.4%", top: "72px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_10px_28px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                  <FacebookIcon className="w-5 h-5 text-[#1877F2] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 2. Instagram (y=44) */}
            <div
              style={{ left: "31.8%", top: "44px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group w-16 h-16 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                  <InstagramIcon className="w-6 h-6 text-[#E4405F] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 3. Center Core Hub: adstudioX (y=20) */}
            <div
              style={{ left: "50%", top: "20px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group relative w-20 h-20 rounded-[22px] bg-white border border-orange-300/90 shadow-[0_18px_42px_-10px_rgba(234,88,12,0.22)] hover:scale-105 transition-all duration-300 flex items-center justify-center">
                  <span className="absolute inset-1.5 rounded-2xl bg-gradient-to-br from-orange-50 to-white pointer-events-none" />
                  <span className="relative z-10 text-3xl font-extrabold tracking-tight text-[#EA580C]">
                    X
                  </span>
                </div>
              </div>
            </div>

            {/* 4. WhatsApp (y=44) */}
            <div
              style={{ left: "68.2%", top: "44px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group w-16 h-16 rounded-2xl bg-white border border-orange-200/85 shadow-[0_12px_30px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                  <WhatsAppIcon className="w-6 h-6 text-[#25D366] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>

            {/* 5. YouTube (y=72) */}
            <div
              style={{ left: "83.6%", top: "72px" }}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div className="connect-node">
                <div className="group w-14 h-14 rounded-2xl bg-white border border-orange-200/85 shadow-[0_10px_28px_-8px_rgba(20,18,16,0.1)] hover:border-[#EA580C]/70 hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                  <YouTubeIcon className="w-5 h-5 text-[#FF0000] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>
          </div>

          {/* Mobile 5-Icon Compact Arch (< 640px) */}
          <div className="sm:hidden relative z-20 flex items-center justify-center gap-2.5 -mb-7">
            <div className="w-11 h-11 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center">
              <FacebookIcon className="w-4 h-4 text-[#1877F2]" />
            </div>
            <div className="w-12 h-12 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-1.5">
              <InstagramIcon className="w-5 h-5 text-[#E4405F]" />
            </div>
            <div className="w-14 h-14 rounded-2xl bg-white border border-orange-300 shadow-md flex items-center justify-center -translate-y-3">
              <span className="text-xl font-extrabold text-[#EA580C]">X</span>
            </div>
            <div className="w-12 h-12 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center -translate-y-1.5">
              <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
            </div>
            <div className="w-11 h-11 rounded-xl bg-white border border-orange-200/80 shadow-sm flex items-center justify-center">
              <YouTubeIcon className="w-4 h-4 text-[#FF0000]" />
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
                Move across every feed seamlessly across Instagram, Facebook, WhatsApp, YouTube, TikTok &amp; LinkedIn unified in one place.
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
