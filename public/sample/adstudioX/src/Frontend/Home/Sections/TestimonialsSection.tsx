"use client";

import React, { useEffect, useRef } from "react";
import { Star } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

interface CollageCard {
  src: string;
  alt: string;
  heightClass: string;
}

// 8-column symmetrical inverted-arch collage matching the editorial layout
const COLLAGE_COLUMNS: { offsetClass: string; cards: CollageCard[] }[] = [
  {
    offsetClass: "mt-10 sm:mt-14",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=500&q=80",
        alt: "Cinema lens shoot",
        heightClass: "h-28 sm:h-36",
      },
      {
        src: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=500&q=80",
        alt: "Editorial fashion reel",
        heightClass: "h-36 sm:h-44",
      },
    ],
  },
  {
    offsetClass: "mt-3 sm:mt-5",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=500&q=80",
        alt: "Studio camera rig",
        heightClass: "h-24 sm:h-28",
      },
      {
        src: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80",
        alt: "Creator portrait",
        heightClass: "h-24 sm:h-28",
      },
      {
        src: "https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=500&q=80",
        alt: "Film production slate",
        heightClass: "h-24 sm:h-28",
      },
    ],
  },
  {
    offsetClass: "mt-6 sm:mt-9",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=500&q=80",
        alt: "Vertical campaign shoot",
        heightClass: "h-48 sm:h-60",
      },
    ],
  },
  {
    offsetClass: "mt-0",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=500&q=80",
        alt: "Studio talent direction",
        heightClass: "h-44 sm:h-52",
      },
    ],
  },
  {
    offsetClass: "mt-0",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=500&q=80",
        alt: "Runway motion look",
        heightClass: "h-44 sm:h-52",
      },
    ],
  },
  {
    offsetClass: "mt-6 sm:mt-9",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=500&q=80",
        alt: "Luxury atelier styling",
        heightClass: "h-48 sm:h-60",
      },
    ],
  },
  {
    offsetClass: "mt-3 sm:mt-5",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=500&q=80",
        alt: "Post-production color suite",
        heightClass: "h-24 sm:h-28",
      },
      {
        src: "https://images.unsplash.com/photo-1488161628813-04466f872be2?auto=format&fit=crop&w=500&q=80",
        alt: "Editorial lookbook",
        heightClass: "h-24 sm:h-28",
      },
      {
        src: "https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=500&q=80",
        alt: "Broadcast lighting set",
        heightClass: "h-24 sm:h-28",
      },
    ],
  },
  {
    offsetClass: "mt-10 sm:mt-14",
    cards: [
      {
        src: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=500&q=80",
        alt: "Brand leadership creative",
        heightClass: "h-28 sm:h-36",
      },
      {
        src: "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=500&q=80",
        alt: "Location cinema scout",
        heightClass: "h-36 sm:h-44",
      },
    ],
  },
];

const TESTIMONIALS = [
  {
    quote:
      "\"adstudioX unified our Instagram Reels, TikTok, and YouTube Shorts into one cohesive visual language. Watch-through retention crossed 94% within the very first campaign.\"",
    name: "Aarav M.",
    role: "Founder, Maison Kora · India",
    avatar:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"Their studio thinks in cinema and distribution simultaneously. Every creator drop landed in lockstep across all our social feeds without losing editorial craft.\"",
    name: "Elena R.",
    role: "Head of Brand, Atelier Sol",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"From 8K studio capture to bespoke sound design and unified telemetry, bringing every social platform under one atelier completely transformed our brand velocity.\"",
    name: "Tariq N.",
    role: "Creative Director, Veloce Dubai",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"We replaced three separate social agencies with adstudioX. Our Reels and TikTok cadence finally feels curated, fast, and directly tied to product launches.\"",
    name: "Zoya K.",
    role: "Marketing Lead, Noor Doha · Qatar",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"Every frame stops the scroll in the first 0.2 seconds. Their color grade and acoustic rhythm gave our luxury fragrance launch 12M+ organic views.\"",
    name: "Rohan S.",
    role: "Co-Founder, Veda Botanics",
    avatar:
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"Coordinating creators across Dubai, Mumbai, and Doha used to be chaos. adstudioX synced every drop into a single cultural moment across every channel.\"",
    name: "Layla H.",
    role: "VP Growth, Dunes Retail · UAE",
    avatar:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80",
  },
  {
    quote:
      "\"Rare combination of museum-grade visual taste and sharp performance telemetry. Our direct social GMV doubled in just two quarters.\"",
    name: "Kabir D.",
    role: "Director, Studio Ark",
    avatar:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80",
  },
];

export default function TestimonialsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const marqueeTrackRef = useRef<HTMLDivElement>(null);

  // Marquee physics & drag state refs (60fps zero-re-render loop)
  const offsetRef = useRef<number | null>(null);
  const autoSpeedRef = useRef(0.75); // Positive = Left -> Right flow
  const dragVelocityRef = useRef(0);
  const isHoveredRef = useRef(false);
  const isDraggingRef = useRef(false);
  const lastXRef = useRef(0);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = sectionRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      gsap.from(".testi-col", {
        scrollTrigger: {
          trigger: el,
          start: "top 80%",
          toggleActions: "play none none reverse",
        },
        y: 36,
        opacity: 0,
        stagger: {
          amount: 0.45,
          from: "center",
        },
        duration: 0.85,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      gsap.from(".testi-heading", {
        scrollTrigger: {
          trigger: el,
          start: "top 68%",
          toggleActions: "play none none reverse",
        },
        y: 24,
        opacity: 0,
        duration: 0.75,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  // Seamless Left-to-Right Marquee + Smooth Hover Deceleration + Hold & Drag Left/Right
  useEffect(() => {
    const track = marqueeTrackRef.current;
    if (!track) return;

    let rafId: number;
    const BASE_SPEED = 0.75; // px/frame left -> right

    const wrapOffset = (x: number, half: number) => {
      if (half <= 0) return 0;
      return ((((x % half) + half) % half) - half);
    };

    const tick = () => {
      const half = track.scrollWidth / 2;

      if (half > 0) {
        if (offsetRef.current === null) {
          offsetRef.current = -half / 2;
        }

        if (!isDraggingRef.current) {
          // Smoothly ease auto-speed toward 0 when hovered, or BASE_SPEED when released
          const targetSpeed = isHoveredRef.current ? 0 : BASE_SPEED;
          autoSpeedRef.current += (targetSpeed - autoSpeedRef.current) * 0.065;

          // Apply eased auto drift + decaying drag inertia
          offsetRef.current += autoSpeedRef.current + dragVelocityRef.current;
          dragVelocityRef.current *= 0.93;
          if (Math.abs(dragVelocityRef.current) < 0.01) {
            dragVelocityRef.current = 0;
          }
        }

        offsetRef.current = wrapOffset(offsetRef.current, half);
        track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const half = track.scrollWidth / 2;
      const deltaX = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      dragVelocityRef.current = deltaX;

      if (offsetRef.current !== null && half > 0) {
        offsetRef.current = wrapOffset(offsetRef.current + deltaX, half);
      }
    };

    const handlePointerUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      document.body.style.cursor = "";
    };

    rafId = requestAnimationFrame(tick);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      document.body.style.cursor = "";
    };
  }, []);

  const handleMarqueePause = () => {
    isHoveredRef.current = true;
  };

  const handleMarqueeResume = () => {
    isHoveredRef.current = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    lastXRef.current = e.clientX;
    dragVelocityRef.current = 0;
    autoSpeedRef.current = 0;
    document.body.style.cursor = "grabbing";
  };

  return (
    <section
      id="testimonials"
      ref={sectionRef}
      className="relative w-full bg-white pt-12 sm:pt-16 pb-6 sm:pb-8 px-4 sm:px-8 border-t border-orange-100 overflow-hidden font-sans"
    >
      <div className="max-w-6xl mx-auto">
        {/* ============================================================
            TOP INVERTED-ARCH PHOTO MOSAIC (8 Staggered Columns)
           ============================================================ */}
        <div className="relative grid grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3.5 items-start">
          {COLLAGE_COLUMNS.map((col, colIdx) => (
            <div
              key={colIdx}
              className={`testi-col flex flex-col gap-2.5 sm:gap-3.5 ${col.offsetClass}`}
            >
              {col.cards.map((card, cardIdx) => (
                <div
                  key={cardIdx}
                  className={`group relative w-full ${card.heightClass} rounded-2xl overflow-hidden bg-orange-50/60 border border-orange-200/50 shadow-[0_6px_20px_rgba(20,18,16,0.05)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(234,88,12,0.14)] hover:border-orange-300/80`}
                >
                  <img
                    src={card.src}
                    alt={card.alt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* ============================================================
            CENTERED EYEBROW PILL + SPLIT-TONE DISPLAY HEADING
           ============================================================ */}
        <div className="testi-heading relative z-10 text-center max-w-2xl mx-auto mt-10 lg:-mt-28 pt-2">
          <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-white border border-orange-200/80 shadow-[0_4px_14px_rgba(234,88,12,0.08)] mb-5">
            <span className="text-xs font-medium text-[#141210]">
              Testimonials
            </span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] leading-[1.12] text-[#141210]">
            Trusted by creatives and leaders
            <span className="block text-stone-400 mt-1">
              across{" "}
              <span className="text-[#EA580C]">every social platform</span>
            </span>
          </h2>
        </div>

        {/* ============================================================
            BOTTOM SEAMLESS LEFT-TO-RIGHT DRAGGABLE MARQUEE (7 Reviews)
           ============================================================ */}
        <div
          onPointerDown={handlePointerDown}
          className="relative w-full mt-8 sm:mt-10 overflow-hidden pt-2 pb-3 cursor-grab active:cursor-grabbing select-none touch-pan-y"
          style={{
            maskImage:
              "linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)",
          }}
        >
          <div
            ref={marqueeTrackRef}
            className="flex w-max will-change-transform"
          >
            {[...TESTIMONIALS, ...TESTIMONIALS].map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                onMouseEnter={handleMarqueePause}
                onMouseLeave={handleMarqueeResume}
                className="w-[310px] sm:w-[360px] shrink-0 pr-6 sm:pr-8"
              >
                <div className="h-full flex flex-col justify-between p-5 sm:p-6 rounded-2xl bg-white border border-transparent hover:bg-[#FFF9F4]/90 hover:border-orange-200/80 hover:shadow-[0_12px_30px_-10px_rgba(234,88,12,0.12)] transition-all duration-300">
                  <div>
                    {/* 5 Orange Editorial Stars */}
                    <div className="flex items-center gap-1 mb-4">
                      {[...Array(5)].map((_, sIdx) => (
                        <Star
                          key={sIdx}
                          className="w-4 h-4 fill-[#F97316] text-[#F97316]"
                        />
                      ))}
                    </div>

                    <p className="text-sm text-stone-600 font-normal leading-relaxed mb-6">
                      {item.quote}
                    </p>
                  </div>

                  {/* Author Lockup */}
                  <div className="flex items-center gap-3.5 pt-2">
                    <img
                      src={item.avatar}
                      alt={item.name}
                      loading="lazy"
                      draggable={false}
                      className="w-10 h-10 rounded-full object-cover border border-orange-200/80 shrink-0 pointer-events-none"
                    />
                    <div>
                      <span className="block text-sm font-semibold text-[#141210] leading-snug">
                        {item.name}
                      </span>
                      <span className="block text-xs text-stone-500">
                        {item.role}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
