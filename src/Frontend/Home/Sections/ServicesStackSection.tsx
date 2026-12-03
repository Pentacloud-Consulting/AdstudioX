"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

interface ServiceSlide {
  num: string;
  tag: string;
  title: string;
  description: string;
  bgClass: string;
  numColorClass: string;
}

const SERVICE_SLIDES: ServiceSlide[] = [
  {
    num: "1",
    tag: "UNIFIED COMMAND",
    title: "Every social platform, orchestrated from one studio.",
    description:
      "We eliminate fragmented agency workflows by connecting Instagram Reels, TikTok, YouTube Shorts, and X into a single cinema pipeline — tailored natively for each feed without diluting your brand.",
    bgClass: "bg-[#FFFFFF]",
    numColorClass: "text-[#141210]",
  },
  {
    num: "2",
    tag: "SHORT-FORM CINEMA",
    title: "8K vertical storytelling engineered for instant attention.",
    description:
      "From concept and RED V-Raptor capture to bespoke 138 BPM acoustic mastering and color grading, every second is sculpted to hold watch-through retention across every vertical surface.",
    bgClass: "bg-[#FFFBF7]",
    numColorClass: "text-[#EA580C]",
  },
  {
    num: "3",
    tag: "CREATOR SYNDICATION",
    title: "Synchronized creator drops that move culture in lockstep.",
    description:
      "We pair flagship brand films with coordinated creator networks and timed release cadences so your narrative lands simultaneously across every audience touchpoint worldwide.",
    bgClass: "bg-[#FFF7EF]",
    numColorClass: "text-[#141210]",
  },
  {
    num: "4",
    tag: "LIVE ATTRIBUTION",
    title: "One telemetry hub linking viral reach directly to revenue.",
    description:
      "Measure cross-channel velocity, 0.2s hook resistance, and direct social commerce conversion in real time — transforming unified social presence into predictable, compounding brand equity.",
    bgClass: "bg-[#FFFFFF]",
    numColorClass: "text-[#EA580C]",
  },
];

export default function ServicesStackSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;

    const mm = gsap.matchMedia();

    mm.add("(min-width: 768px)", () => {
      const slides = slideRefs.current.filter(Boolean) as HTMLDivElement[];
      if (slides.length < 4) return;

      const getSpineWidth = () => {
        const raw = getComputedStyle(track).getPropertyValue("--spine").trim();
        return parseFloat(raw) || 88;
      };

      const getSlideDistance = () => {
        return -(track.clientWidth - 4 * getSpineWidth());
      };

      // Reset x positions cleanly
      gsap.set(slides, { x: 0 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.85,
          invalidateOnRefresh: true,
        },
      });

      scrollTriggerRef.current = tl.scrollTrigger || null;

      // Dwell briefly on Slide 1 before Slide 2 glides from right to left
      tl.to({}, { duration: 0.3 })
        .to(slides[1], {
          x: getSlideDistance,
          duration: 1,
          ease: "none",
        })
        .to({}, { duration: 0.2 })
        .to(slides[2], {
          x: getSlideDistance,
          duration: 1,
          ease: "none",
        })
        .to({}, { duration: 0.2 })
        .to(slides[3], {
          x: getSlideDistance,
          duration: 1,
          ease: "none",
        })
        .to({}, { duration: 0.35 });

      return () => {
        scrollTriggerRef.current = null;
      };
    });

    return () => {
      mm.revert();
    };
  }, []);

  // Optional smooth jump when user clicks any slide spine on desktop
  const handleSpineClick = (index: number) => {
    const st = scrollTriggerRef.current;
    if (!st) return;

    // Progress milestones corresponding to each slide settling into open position:
    // timeline total duration = 0.3 + 1 + 0.2 + 1 + 0.2 + 1 + 0.35 = 4.05
    const targets = [0.05, 0.34, 0.63, 0.94];
    const progress = targets[index] ?? 0;
    const targetScroll = st.start + (st.end - st.start) * progress;

    window.scrollTo({
      top: targetScroll,
      behavior: "smooth",
    });
  };

  return (
    <section
      id="services"
      ref={sectionRef}
      className="relative w-full md:h-[360vh] bg-[#FFFDF9] border-t border-orange-200/70 select-none"
    >
      {/* Desktop Sticky Horizontal Stacking Drawer */}
      <div className="hidden md:flex sticky top-0 h-screen w-full flex-col pt-[69px] overflow-hidden bg-[#FFFDF9]">
        {/* Editorial Section Header */}
        <div className="w-full px-8 lg:px-12 py-5 border-b border-orange-200/80 flex items-center bg-[#FFFDF9] shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
            <h2 className="font-sans text-2xl lg:text-3xl font-semibold tracking-[-0.03em] text-[#141210]">
              Our Services
            </h2>
          </div>
        </div>

        {/* 4-Panel Sliding Accordion Track */}
        <div
          ref={trackRef}
          className="relative flex-1 w-full overflow-hidden [--spine:68px] lg:[--spine:92px]"
        >
          {SERVICE_SLIDES.map((slide, idx) => {
            const leftOffset =
              idx === 0
                ? "0px"
                : `calc(100% - ${4 - idx} * var(--spine))`;

            return (
              <div
                key={slide.num}
                ref={(el) => {
                  slideRefs.current[idx] = el;
                }}
                onClick={() => handleSpineClick(idx)}
                style={{
                  left: leftOffset,
                  width: "calc(100% - 3 * var(--spine))",
                  zIndex: (idx + 1) * 10,
                }}
                className={`absolute top-0 bottom-0 ${slide.bgClass} ${
                  idx > 0 ? "border-l border-orange-200/90 shadow-[-12px_0_32px_rgba(20,18,16,0.04)]" : ""
                } overflow-hidden will-change-transform cursor-pointer group`}
              >
                <div className="relative w-full h-full flex flex-col justify-end pt-8 pb-6 lg:pt-10 lg:pb-10 pl-2.5 lg:pl-4 pr-8 lg:pr-14">
                  {/* Bottom Row: Giant Number Spine on Left + Editorial Copy on Right */}
                  <div className="relative flex items-end justify-between gap-8 lg:gap-14 pb-1">
                    {/* Giant Bold Display Numeral (cleanly visible in collapsed left/right spines) */}
                    <span
                      className={`font-sans font-black text-[13rem] lg:text-[18rem] xl:text-[21rem] leading-[0.74] tracking-tighter ${slide.numColorClass} select-none shrink-0 transition-transform duration-500 group-hover:scale-[1.02]`}
                    >
                      {slide.num}
                    </span>

                    {/* Editorial Service Content */}
                    <div className="max-w-lg xl:max-w-xl pb-2 pr-2 lg:pr-6">
                      <span className="block text-xs font-sans font-semibold tracking-[0.14em] uppercase text-[#EA580C] mb-3">
                        0{slide.num} {"//"} {slide.tag}
                      </span>
                      <h3 className="font-sans text-2xl lg:text-4xl font-semibold tracking-[-0.03em] text-[#141210] leading-[1.15] mb-3">
                        {slide.title}
                      </h3>
                      <p className="text-xs lg:text-sm text-stone-600 font-normal leading-relaxed mb-6">
                        {slide.description}
                      </p>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-fit"
                      >
                        <ShimmerButton
                          onClick={() =>
                            document
                              .querySelector("#contact")
                              ?.scrollIntoView({ behavior: "smooth" })
                          }
                        >
                          {`Explore Pillar 0${slide.num}`}
                        </ShimmerButton>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Clean Vertical Stacked Layout (< 768px) */}
      <div className="md:hidden w-full bg-[#FFFDF9]">
        <div className="px-6 py-5 border-b border-orange-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
            <h2 className="font-sans text-2xl font-semibold tracking-[-0.03em] text-[#141210]">
              Our Services
            </h2>
          </div>
          <span className="text-[11px] font-sans font-semibold tracking-[0.14em] uppercase text-[#EA580C]">
            4 Pillars
          </span>
        </div>

        <div className="divide-y divide-orange-200/70">
          {SERVICE_SLIDES.map((slide) => (
            <div key={slide.num} className={`${slide.bgClass} p-6 flex flex-col gap-5`}>
              <div className="flex items-baseline justify-between">
                <span
                  className={`font-sans font-black text-7xl leading-none tracking-tighter ${slide.numColorClass}`}
                >
                  {slide.num}
                </span>
                <span className="text-[11px] font-sans font-semibold tracking-[0.14em] uppercase text-[#EA580C]">
                  {slide.tag}
                </span>
              </div>

              <div>
                <h3 className="font-sans text-2xl font-semibold tracking-[-0.025em] text-[#141210] leading-snug mb-2">
                  {slide.title}
                </h3>
                <p className="text-sm text-stone-600 font-normal leading-relaxed mb-5">
                  {slide.description}
                </p>
                <div className="w-fit">
                  <ShimmerButton
                    onClick={() =>
                      document
                        .querySelector("#contact")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    {`Explore Pillar 0${slide.num}`}
                  </ShimmerButton>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
