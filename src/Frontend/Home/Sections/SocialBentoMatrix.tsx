"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export default function SocialBentoMatrix() {
  const matrixRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = matrixRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      // Editorial title entrance
      gsap.from(".bento-header", {
        scrollTrigger: {
          trigger: el,
          start: "top 82%",
          toggleActions: "play none none reverse",
        },
        y: 24,
        opacity: 0,
        duration: 0.75,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });

      // Clean staggered entrance when scrolling into section
      gsap.from(".bento-card", {
        scrollTrigger: {
          trigger: el,
          start: "top 80%",
          toggleActions: "play none none reverse",
        },
        y: 35,
        opacity: 0,
        scale: 0.96,
        stagger: {
          amount: 0.35,
          from: "center",
        },
        duration: 0.85,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={matrixRef}
      className="w-full max-w-[1100px] mx-auto select-none font-sans"
    >
      {/* Clean keyframe animations for high-end editorial loop movement */}
      <style>{`
        @keyframes gauge-draw {
          0% { stroke-dashoffset: 173; }
          45% { stroke-dashoffset: 15; }
          75% { stroke-dashoffset: 15; }
          100% { stroke-dashoffset: 173; }
        }
        @keyframes orbit-cw {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes orbit-ccw {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes sweep-line {
          0% { left: 0%; opacity: 0; }
          10% { opacity: 0.9; }
          90% { opacity: 0.9; }
          100% { left: 100%; opacity: 0; }
        }
        @keyframes wave-bounce {
          0%, 100% { transform: scaleY(0.2); }
          50% { transform: scaleY(1); }
        }
        @keyframes flow-seq {
          0%, 100% { opacity: 0.25; transform: scale(0.9); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        @keyframes focus-rack {
          0%, 100% { transform: rotate(-28deg); }
          50% { transform: rotate(32deg); }
        }
        @keyframes iris-breathe {
          0%, 100% { transform: scale(0.84) rotate(0deg); opacity: 0.75; }
          50% { transform: scale(1.06) rotate(30deg); opacity: 1; }
        }
        @keyframes scale-slide {
          0%, 100% { transform: translateX(-14px); }
          50% { transform: translateX(14px); }
        }
        @keyframes hub-ripple {
          0% { transform: scale(0.8); opacity: 0.85; }
          100% { transform: scale(2.8); opacity: 0; }
        }
      `}</style>

      {/* Section Title Header based on adstudioX */}
      <div className="bento-header text-center max-w-2xl mx-auto mb-12 sm:mb-14">
        <h2 className="font-sans text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#141210] leading-tight">
          Inside the adstudio<span className="font-extrabold text-[#EA580C]">X</span>{" "}
          <span className="italic font-bold text-[#EA580C]">Ecosystem.</span>
        </h2>
      </div>

      {/* ============================================================
          9-BOX BENTO GRID (Image 2 Structure in Pure Luxury Editorial Style)
          - No tacky neon pill badges
          - Refined typography (Serif + Mono)
          - Continuous smooth looping animations
         ============================================================ */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* ========================================================
            COLUMN 1 (Outer Left)
           ======================================================== */}
        <div className="flex flex-col gap-4">
          
          {/* CARD 1: Trajectory */}
          <div className="bento-card flex-1 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[210px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-orange-500/80">01</span>
              <span className="text-xs font-serif italic text-stone-600">Trajectory</span>
            </div>

            {/* Diagram: Flowing vector path with floating bead */}
            <div className="relative w-full h-24 my-auto flex items-center justify-center">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 220 60">
                <defs>
                  <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EA580C" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Shaded Area */}
                <path
                  d="M 5 52 Q 70 52, 130 28 T 215 10 L 215 58 L 5 58 Z"
                  fill="url(#curveFill)"
                />

                {/* Hairline Curve */}
                <path
                  d="M 5 52 Q 70 52, 130 28 T 215 10"
                  fill="none"
                  stroke="#EA580C"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                {/* Origin & Peak Nodes */}
                <circle cx="5" cy="52" r="2.5" fill="#EA580C" />
                <circle cx="215" cy="10" r="3.5" fill="#EA580C" />

                {/* Tracer Bead */}
                <circle r="4" fill="#FB923C">
                  <animateMotion
                    path="M 5 52 Q 70 52, 130 28 T 215 10"
                    dur="2.5s"
                    repeatCount="indefinite"
                  />
                </circle>
              </svg>
            </div>

            <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
              <span className="text-base font-serif font-medium text-[#141210]">5.4M Views</span>
              <span className="text-[10px] font-mono text-stone-400">FYP VELOCITY</span>
            </div>
          </div>

          {/* CARD 7: Cadence */}
          <div className="bento-card flex-1 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[195px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-orange-500/80">07</span>
              <span className="text-xs font-serif italic text-stone-600">Cadence</span>
            </div>

            {/* Diagram: Minimalist 7-day sequencing pulse */}
            <div className="my-auto py-2">
              <div className="grid grid-cols-7 gap-2 text-center">
                {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <span className="text-[9px] font-mono text-stone-400">{day}</span>
                    <div
                      className={`w-6 h-9 rounded-md flex items-center justify-center font-mono text-xs transition-all ${
                        i === 4 || i === 6
                          ? "bg-[#EA580C] text-white font-medium shadow-[0_4px_12px_rgba(234,88,12,0.28)]"
                          : "bg-orange-50/70 text-stone-500"
                      }`}
                      style={{
                        animation: i === 4 || i === 6 ? `flow-seq 2.2s ease-in-out ${i * 0.25}s infinite` : "none",
                      }}
                    >
                      {i + 1}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
              <span className="text-base font-serif font-medium text-[#141210]">Weekly Drop</span>
              <span className="text-[10px] font-mono text-stone-400">PRIME TIMING</span>
            </div>
          </div>

        </div>

        {/* ========================================================
            COLUMNS 2 & 3 (Center Stack)
           ======================================================== */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          
          {/* Top Row: Card 2 & Card 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* CARD 2: Ecosystem */}
            <div className="bento-card bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[165px]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-mono text-orange-500/80">02</span>
                <span className="text-xs font-serif italic text-stone-600">Ecosystem</span>
              </div>

              {/* Diagram: Planetary Orbital Model */}
              <div className="relative w-28 h-20 my-auto mx-auto flex items-center justify-center">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 100 80">
                  {/* Concentric Elliptical Orbit Rings */}
                  <ellipse cx="50" cy="40" rx="42" ry="18" fill="none" stroke="#F5E8DC" strokeWidth="1.2" />
                  <ellipse cx="50" cy="40" rx="30" ry="12" fill="none" stroke="#F5E8DC" strokeWidth="1.2" />
                  <ellipse cx="50" cy="40" rx="18" ry="7" fill="none" stroke="#F5E8DC" strokeWidth="1.2" />

                  {/* Center Sun Core */}
                  <circle cx="50" cy="40" r="3.5" fill="#141210" />

                  {/* Orbiting Satellite Dots */}
                  <g style={{ transformOrigin: "50px 40px", animation: "orbit-cw 6s linear infinite" }}>
                    <circle cx="92" cy="40" r="2.5" fill="#EA580C" />
                  </g>
                  <g style={{ transformOrigin: "50px 40px", animation: "orbit-ccw 4.5s linear infinite" }}>
                    <circle cx="20" cy="40" r="2.5" fill="#FB923C" />
                  </g>
                  <g style={{ transformOrigin: "50px 40px", animation: "orbit-cw 3s linear infinite" }}>
                    <circle cx="68" cy="40" r="2" fill="#78716C" />
                  </g>
                </svg>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
                <span className="text-sm font-serif font-medium text-[#141210]">9.2M Reach</span>
                <span className="text-[10px] font-mono text-stone-400">4 CHANNELS</span>
              </div>
            </div>

            {/* CARD 3: Acoustics */}
            <div className="bento-card bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[165px]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-mono text-orange-500/80">03</span>
                <span className="text-xs font-serif italic text-stone-600">Acoustics</span>
              </div>

              {/* Diagram: Minimalist 18-bar Soundwave */}
              <div className="flex items-center justify-between h-14 my-auto px-2">
                {[0.3, 0.7, 0.5, 0.95, 0.4, 0.85, 0.65, 0.8, 0.45, 0.9, 0.6, 0.8, 0.5, 0.85, 0.35, 0.7, 0.95, 0.45].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full origin-bottom ${
                      h >= 0.85 ? "bg-[#EA580C]" : "bg-[#141210]/80"
                    }`}
                    style={{
                      height: `${h * 100}%`,
                      animation: `wave-bounce ${0.9 + (i % 4) * 0.18}s ease-in-out ${i * 0.05}s infinite alternate`,
                    }}
                  />
                ))}
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
                <span className="text-sm font-serif font-medium text-[#141210]">138 BPM</span>
                <span className="text-[10px] font-mono text-stone-400">HIGH FREQUENCY</span>
              </div>
            </div>

          </div>

          {/* CARD 4: Cinema Master (Featured Center Hero Canvas) */}
          <div className="bento-card bg-white border border-stone-200/80 rounded-2xl p-6 flex flex-col justify-between shadow-[0_2px_16px_rgba(20,18,16,0.03)] hover:shadow-[0_12px_32px_rgba(234,88,12,0.09)] hover:border-orange-300/70 transition-all duration-300 relative min-h-[200px] overflow-hidden">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
              <span className="text-[11px] font-mono text-orange-500/85">04 // PRODUCTION CANON</span>
              <span className="text-xs font-serif italic text-stone-600">Short-Form Cinema</span>
            </div>

            {/* Diagram: Viewfinder Canvas with Sweeping Playhead Beam */}
            <div className="relative w-full h-24 my-auto overflow-hidden">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 500 70" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="heroGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EA580C" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Grid guidelines */}
                <line x1="0" y1="20" x2="500" y2="20" stroke="#F5EFEA" strokeDasharray="3 3" />
                <line x1="0" y1="48" x2="500" y2="48" stroke="#F5EFEA" strokeDasharray="3 3" />

                {/* Retention Waveform */}
                <path
                  d="M 0 50 Q 80 46, 160 28 T 320 22 T 440 16 T 500 12 L 500 70 L 0 70 Z"
                  fill="url(#heroGradient)"
                />
                <path
                  d="M 0 50 Q 80 46, 160 28 T 320 22 T 440 16 T 500 12"
                  fill="none"
                  stroke="#141210"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>

              {/* Sweeping Laser Beam Playhead */}
              <div
                className="absolute top-0 bottom-0 w-px bg-orange-500 shadow-[0_0_8px_#f97316]"
                style={{
                  animation: "sweep-line 3.2s ease-in-out infinite",
                }}
              >
                <span className="absolute top-1 -left-1 w-2.5 h-2.5 rounded-full bg-orange-500" />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-stone-100 font-mono text-xs">
              <span className="text-[#141210] font-medium">12.8M IMPRESSIONS</span>
              <span className="text-orange-600 font-medium">96.4% RETENTION</span>
              <span className="text-[#141210] font-medium">4K HDR</span>
            </div>
          </div>

          {/* Bottom Row: Card 5 & Card 6 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* CARD 5: Retention */}
            <div className="bento-card bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[165px]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-mono text-orange-500/80">05</span>
                <span className="text-xs font-serif italic text-stone-600">Retention</span>
              </div>

              {/* Diagram: Clean Architectural Semicircular Arc (Zero Needle Overlap!) */}
              <div className="relative flex items-center justify-center my-auto py-1">
                <svg className="w-32 h-18 overflow-visible" viewBox="0 0 140 75">
                  <defs>
                    <linearGradient id="retGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#EA580C" />
                      <stop offset="100%" stopColor="#FB923C" />
                    </linearGradient>
                  </defs>

                  {/* Faint Background Track */}
                  <path
                    d="M 15 70 A 55 55 0 0 1 125 70"
                    fill="none"
                    stroke="#FFF1E6"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />

                  {/* Smooth Filling Colored Arc */}
                  <path
                    d="M 15 70 A 55 55 0 0 1 125 70"
                    fill="none"
                    stroke="url(#retGrad)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    style={{
                      strokeDasharray: 173,
                      animation: "gauge-draw 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite",
                    }}
                  />
                </svg>

                {/* Pure, Unobstructed Readout */}
                <div className="absolute bottom-0 text-center pointer-events-none">
                  <span className="text-2xl font-serif font-normal text-[#141210] block leading-none">
                    94.8%
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
                <span className="text-sm font-serif font-medium text-[#141210]">Completion</span>
                <span className="text-[10px] font-mono text-stone-400">BENCHMARK</span>
              </div>
            </div>

            {/* CARD 6: Velocity */}
            <div className="bento-card bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[165px]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-mono text-orange-500/80">06</span>
                <span className="text-xs font-serif italic text-stone-600">Velocity</span>
              </div>

              {/* Diagram: Minimal Financial Sparkline Curve */}
              <div className="relative w-full h-14 my-auto flex items-center justify-center">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 180 40">
                  <path
                    d="M 0 35 Q 25 32, 55 22 T 110 18 T 150 8 T 180 4"
                    fill="none"
                    stroke="#141210"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="180" cy="4" r="2.5" fill="#141210" />
                  <circle r="3.5" fill="#EA580C">
                    <animateMotion
                      path="M 0 35 Q 25 32, 55 22 T 110 18 T 150 8 T 180 4"
                      dur="2.4s"
                      repeatCount="indefinite"
                    />
                  </circle>
                </svg>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
                <span className="text-sm font-serif font-medium text-[#141210]">+$248K</span>
                <span className="text-[10px] font-mono text-stone-400">DIRECT GMV</span>
              </div>
            </div>

          </div>

        </div>

        {/* ========================================================
            COLUMN 4 (Outer Right)
           ======================================================== */}
        <div className="flex flex-col gap-4">
          
          {/* CARD 8: Optics */}
          <div className="bento-card flex-1 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[210px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-orange-500/80">08</span>
              <span className="text-xs font-serif italic text-stone-600">Optics</span>
            </div>

            {/* Diagram: Mechanical Cinema Aperture Iris + Sliding Focus Scale */}
            <div className="relative w-full h-28 my-auto flex flex-col items-center justify-center bg-[#FFF9F4] border border-orange-100/90 rounded-xl overflow-hidden px-3 py-2">
              <span className="absolute top-2 left-2 w-2 h-2 border-t border-l border-orange-400/80" />
              <span className="absolute top-2 right-2 w-2 h-2 border-t border-r border-orange-400/80" />
              <span className="absolute bottom-2 left-2 w-2 h-2 border-b border-l border-orange-400/80" />
              <span className="absolute bottom-2 right-2 w-2 h-2 border-b border-r border-orange-400/80" />

              <svg className="w-20 h-16 overflow-visible" viewBox="0 0 80 68">
                {/* Outer Calibrated Focus Dial Ring */}
                <g style={{ transformOrigin: "40px 32px", animation: "focus-rack 4.2s ease-in-out infinite" }}>
                  <circle
                    cx="40"
                    cy="32"
                    r="23"
                    fill="none"
                    stroke="#FDBA74"
                    strokeWidth="1.2"
                    strokeDasharray="2 5"
                  />
                  <line x1="40" y1="6" x2="40" y2="11" stroke="#EA580C" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="40" y1="53" x2="40" y2="58" stroke="#EA580C" strokeWidth="1.5" strokeLinecap="round" />
                </g>

                {/* Breathing Hexagonal Cinema Iris */}
                <g style={{ transformOrigin: "40px 32px", animation: "iris-breathe 3.4s ease-in-out infinite" }}>
                  <polygon
                    points="40,18 52,25 52,39 40,46 28,39 28,25"
                    fill="rgba(234,88,12,0.06)"
                    stroke="#EA580C"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Precision Center Crosshair */}
                <line x1="35" y1="32" x2="45" y2="32" stroke="#141210" strokeWidth="1" />
                <line x1="40" y1="27" x2="40" y2="37" stroke="#141210" strokeWidth="1" />
                <circle cx="40" cy="32" r="1.5" fill="#EA580C" />
              </svg>

              {/* Sliding Calibrated Focus Distance Ruler */}
              <div className="relative w-32 h-3.5 mt-1 overflow-hidden flex items-center justify-center">
                <div
                  className="flex items-center gap-2"
                  style={{ animation: "scale-slide 4.2s ease-in-out infinite" }}
                >
                  {[1, 2, 1, 1, 3, 1, 1, 2, 1, 1, 3, 1, 1, 2, 1].map((h, i) => (
                    <span
                      key={i}
                      className={`w-px rounded-full ${
                        h === 3 ? "h-2.5 bg-stone-500" : h === 2 ? "h-2 bg-stone-300" : "h-1.5 bg-stone-200"
                      }`}
                    />
                  ))}
                </div>
                {/* Fixed Center Orange Focus Index Needle */}
                <span className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#EA580C] rounded-full" />
              </div>
            </div>

            <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
              <span className="text-base font-serif font-medium text-[#141210]">8K VV</span>
              <span className="text-[10px] font-mono text-stone-400">180° SHUTTER</span>
            </div>
          </div>

          {/* CARD 9: Coordinates */}
          <div className="bento-card flex-1 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-[0_2px_12px_rgba(20,18,16,0.02)] hover:shadow-[0_10px_28px_rgba(234,88,12,0.08)] hover:border-orange-300/70 transition-all duration-300 min-h-[195px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-orange-500/80">09</span>
              <span className="text-xs font-serif italic text-stone-600">Audience</span>
            </div>

            {/* Diagram: Inter-Hub Global Signal Arcs (NYC ↔ LDN ↔ TYO) */}
            <div className="relative w-full h-24 my-auto flex items-center justify-center">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 220 76">
                {/* Horizon Base & Subtle Latitude Meridian */}
                <line x1="16" y1="54" x2="204" y2="54" stroke="#F5EFEA" strokeWidth="1" />
                <path
                  d="M 24 54 Q 110 10 196 54"
                  fill="none"
                  stroke="#FED7AA"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* Signal Arc 1: NYC -> LDN */}
                <path
                  d="M 40 48 Q 75 12 110 28"
                  fill="none"
                  stroke="#EA580C"
                  strokeOpacity="0.35"
                  strokeWidth="1.4"
                />
                {/* Signal Arc 2: LDN -> TYO */}
                <path
                  d="M 110 28 Q 145 12 180 48"
                  fill="none"
                  stroke="#EA580C"
                  strokeOpacity="0.35"
                  strokeWidth="1.4"
                />

                {/* Traveling Signal Packets */}
                <circle r="2.8" fill="#EA580C">
                  <animateMotion path="M 40 48 Q 75 12 110 28" dur="2.2s" repeatCount="indefinite" />
                </circle>
                <circle r="2.8" fill="#FB923C">
                  <animateMotion path="M 110 28 Q 145 12 180 48" dur="2.2s" begin="0.8s" repeatCount="indefinite" />
                </circle>

                {/* Hub 1: IND */}
                <g transform="translate(40, 48)">
                  <circle
                    r="5"
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="1"
                    style={{ animation: "hub-ripple 2.4s ease-out infinite" }}
                  />
                  <circle r="2.8" fill="#141210" />
                  <text y="18" textAnchor="middle" className="fill-stone-400 text-[8px] font-sans font-semibold">
                    IND
                  </text>
                </g>

                {/* Hub 2: DXB (UAE Dubai) */}
                <g transform="translate(110, 28)">
                  <circle
                    r="5"
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="1"
                    style={{ animation: "hub-ripple 2.4s ease-out 0.8s infinite" }}
                  />
                  <circle r="3.2" fill="#EA580C" />
                  <text y="20" textAnchor="middle" className="fill-[#141210] text-[8px] font-sans font-bold">
                    DXB
                  </text>
                </g>

                {/* Hub 3: QAT (Qatar) */}
                <g transform="translate(180, 48)">
                  <circle
                    r="5"
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="1"
                    style={{ animation: "hub-ripple 2.4s ease-out 1.6s infinite" }}
                  />
                  <circle r="2.8" fill="#141210" />
                  <text y="18" textAnchor="middle" className="fill-stone-400 text-[8px] font-sans font-semibold">
                    QAT
                  </text>
                </g>
              </svg>
            </div>

            <div className="flex items-baseline justify-between pt-2 border-t border-stone-100">
              <span className="text-base font-sans font-medium text-[#141210]">Global Hubs</span>
              <span className="text-[10px] font-sans font-semibold tracking-wider text-stone-400">INDIA · UAE · QATAR</span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
