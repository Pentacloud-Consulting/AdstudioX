"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

interface FloatingAvatar {
  src: string;
  alt: string;
  positionClass: string;
  sizeClass: string;
  bgTint: string;
  floatDuration: string;
  floatDelay: string;
}

const FLOATING_AVATARS: FloatingAvatar[] = [
  // Left Cluster (4 staggered portraits matching reference silhouette)
  {
    src: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80",
    alt: "Creative producer",
    positionClass: "top-[18%] left-[4%] lg:left-[5%]",
    sizeClass: "w-14 h-14 lg:w-16 lg:h-16",
    bgTint: "bg-orange-100/80",
    floatDuration: "5.2s",
    floatDelay: "0s",
  },
  {
    src: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80",
    alt: "Film director",
    positionClass: "top-[10%] left-[16%] lg:left-[18%]",
    sizeClass: "w-16 h-16 lg:w-20 lg:h-20",
    bgTint: "bg-stone-100",
    floatDuration: "6.1s",
    floatDelay: "0.4s",
  },
  {
    src: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=240&q=80",
    alt: "Brand strategist",
    positionClass: "top-[48%] left-[9%] lg:left-[11%]",
    sizeClass: "w-14 h-14 lg:w-16 lg:h-16",
    bgTint: "bg-orange-50",
    floatDuration: "4.8s",
    floatDelay: "0.9s",
  },
  {
    src: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=240&q=80",
    alt: "Campaign lead",
    positionClass: "bottom-[10%] left-[4%] lg:left-[5%]",
    sizeClass: "w-11 h-11 lg:w-13 lg:h-13",
    bgTint: "bg-amber-50",
    floatDuration: "5.6s",
    floatDelay: "0.2s",
  },
  {
    src: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=240&q=80",
    alt: "Art director",
    positionClass: "bottom-[12%] left-[21%] lg:left-[23%]",
    sizeClass: "w-16 h-16 lg:w-[74px] lg:h-[74px]",
    bgTint: "bg-orange-100/70",
    floatDuration: "6.4s",
    floatDelay: "0.6s",
  },

  // Right Cluster (4 staggered portraits matching reference silhouette)
  {
    src: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80",
    alt: "Creator talent",
    positionClass: "top-[8%] right-[15%] lg:right-[17%]",
    sizeClass: "w-16 h-16 lg:w-[74px] lg:h-[74px]",
    bgTint: "bg-orange-100/80",
    floatDuration: "5.8s",
    floatDelay: "0.3s",
  },
  {
    src: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=240&q=80",
    alt: "Motion editor",
    positionClass: "top-[20%] right-[4%] lg:right-[5%]",
    sizeClass: "w-12 h-12 lg:w-14 lg:h-14",
    bgTint: "bg-amber-50",
    floatDuration: "4.6s",
    floatDelay: "1.1s",
  },
  {
    src: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=240&q=80",
    alt: "Sound designer",
    positionClass: "top-[46%] right-[8%] lg:right-[9%]",
    sizeClass: "w-14 h-14 lg:w-16 lg:h-16",
    bgTint: "bg-stone-100",
    floatDuration: "6.2s",
    floatDelay: "0.5s",
  },
  {
    src: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&q=80",
    alt: "Social strategist",
    positionClass: "bottom-[10%] right-[12%] lg:right-[14%]",
    sizeClass: "w-16 h-16 lg:w-20 lg:h-20",
    bgTint: "bg-orange-100/75",
    floatDuration: "5.4s",
    floatDelay: "0.8s",
  },
  {
    src: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=240&q=80",
    alt: "Cinematographer",
    positionClass: "bottom-[18%] right-[25%] lg:right-[26%]",
    sizeClass: "w-11 h-11 lg:w-13 lg:h-13",
    bgTint: "bg-orange-50",
    floatDuration: "4.9s",
    floatDelay: "1.4s",
  },
];

export default function CtaSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = sectionRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      gsap.from(".cta-card-shell", {
        scrollTrigger: {
          trigger: el,
          start: "top 82%",
          toggleActions: "play none none reverse",
        },
        y: 36,
        opacity: 0,
        duration: 0.85,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      gsap.from(".cta-avatar-pop", {
        scrollTrigger: {
          trigger: el,
          start: "top 78%",
          toggleActions: "play none none reverse",
        },
        scale: 0.65,
        opacity: 0,
        stagger: {
          amount: 0.5,
          from: "random",
        },
        duration: 0.8,
        ease: "back.out(1.6)",
        clearProps: "transform,opacity",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="cta"
      ref={sectionRef}
      className="relative w-full bg-[#FFFCF9] py-16 sm:py-24 px-4 sm:px-8 border-t border-orange-100 font-sans overflow-hidden"
    >
      <style>{`
        @keyframes cta-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-9px); }
        }
      `}</style>

      <div className="max-w-6xl mx-auto">
        <div className="cta-card-shell relative w-full min-h-[340px] sm:min-h-[390px] rounded-[28px] bg-white border border-orange-200/75 shadow-[0_24px_64px_-24px_rgba(234,88,12,0.14),0_8px_24px_-12px_rgba(20,18,16,0.05)] px-6 py-16 sm:py-20 flex flex-col items-center justify-center overflow-hidden">
          {/* Whisper-soft warm orange center radial backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,237,213,0.45)_0%,rgba(255,255,255,0)_68%)]"
          />

          {/* Floating Portrait Cluster (Desktop & Tablet) */}
          <div className="hidden md:block pointer-events-none absolute inset-0">
            {FLOATING_AVATARS.map((avatar, idx) => (
              <div
                key={idx}
                className={`cta-avatar-pop pointer-events-auto absolute ${avatar.positionClass} ${avatar.sizeClass}`}
              >
                <div
                  className={`w-full h-full rounded-full overflow-hidden ${avatar.bgTint} border-2 border-white ring-1 ring-orange-200/70 shadow-[0_10px_24px_rgba(20,18,16,0.08)] hover:ring-[#EA580C]/70 hover:scale-110 transition-all duration-300`}
                  style={{
                    animation: `cta-float ${avatar.floatDuration} ease-in-out ${avatar.floatDelay} infinite`,
                  }}
                >
                  <img
                    src={avatar.src}
                    alt={avatar.alt}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Compact Overlapping Avatar Strip (Mobile < 768px) */}
          <div className="md:hidden relative z-10 flex items-center justify-center -space-x-2.5 mb-6">
            {FLOATING_AVATARS.slice(0, 6).map((avatar, idx) => (
              <div
                key={idx}
                className={`w-10 h-10 rounded-full overflow-hidden ${avatar.bgTint} border-2 border-white ring-1 ring-orange-200/80 shadow-sm`}
              >
                <img
                  src={avatar.src}
                  alt={avatar.alt}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>

          {/* Center Editorial Lockup (Zero Pricing / Money / Subscription Copy) */}
          <div className="relative z-10 text-center max-w-lg mx-auto">
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#141210] leading-[1.1] mb-4">
              Ready to elevate{" "}
              <span className="italic font-bold text-[#EA580C]">your brand?</span>
            </h2>

            <p className="text-sm sm:text-base text-stone-500 font-normal leading-relaxed max-w-md mx-auto mb-8">
              Unite short-form cinema, creator voices, and every social feed under one cohesive creative studio.
            </p>

            <ShimmerButton
              onClick={() =>
                document
                  .querySelector("#contact")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              Get Started
            </ShimmerButton>
          </div>
        </div>
      </div>
    </section>
  );
}
