"use client";

import React, { useEffect, useRef, useState } from "react";
import Navbar from "@/Frontend/Components/Navbar";
import AdstudioXText from "@/Frontend/UI Components/Home/AdstudioXText";
import MediaCollageGrid from "@/Frontend/UI Components/Home/MediaCollageGrid";
import ThreeDCarousel from "@/Frontend/UI Components/Home/ThreeDCarousel";
import SocialMediaConnect from "@/Frontend/Home/Sections/SocialMediaConnect";
import ServicesStackSection from "@/Frontend/Home/Sections/ServicesStackSection";
import TestimonialsSection from "@/Frontend/Home/Sections/TestimonialsSection";
import CtaSection from "@/Frontend/Home/Sections/CtaSection";
import FooterSection from "@/Frontend/Home/Sections/FooterSection";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";
import SmoothScroll from "@/Frontend/Components/SmoothScroll";
import FontStyle from "@/Frontend/Components/Font Style";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export default function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const titleWrapperRef = useRef<HTMLDivElement>(null);
  const collageWrapperRef = useRef<HTMLDivElement>(null);
  const morphShapeRef = useRef<HTMLDivElement>(null);
  const blackContentRef = useRef<HTMLDivElement>(null);
  const [isDarkNav, setIsDarkNav] = useState(false);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const container = containerRef.current;
    const titleWrapper = titleWrapperRef.current;
    const collageWrapper = collageWrapperRef.current;
    const morphShape = morphShapeRef.current;
    const blackContent = blackContentRef.current;

    if (!container || !titleWrapper || !collageWrapper || !morphShape || !blackContent) return;

    const ctx = gsap.context(() => {
      // Set initial state
      gsap.set(titleWrapper, { x: 0, scale: 1 });
      gsap.set(collageWrapper, { xPercent: 105, opacity: 0 });
      gsap.set(morphShape, {
        width: 0,
        height: 0,
        borderRadius: "50%",
        autoAlpha: 0,
        scale: 0,
      });
      gsap.set(blackContent, {
        autoAlpha: 0,
        y: 35,
        pointerEvents: "none",
      });

      // Master Scroll-scrubbed timeline for Pinned Hero Stage
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            // Dynamic navbar tint only while showcase covers screen
            const nextIsDark = self.progress >= 0.62 && self.progress < 0.98;
            setIsDarkNav((prev) => (prev === nextIsDark ? prev : nextIsDark));
          },
        },
      });

      const getDockedTitleLayout = () => {
        const vw = window.innerWidth;
        if (vw < 768) {
          return { x: 0, scale: 0.82 };
        }
        const leftMargin = vw >= 1024 ? 56 : 32;
        const maxRightEdge = vw * 0.47;
        const availableWidth = Math.max(220, maxRightEdge - leftMargin);
        const naturalWidth = Math.max(1, titleWrapper.offsetWidth);
        const dockedScale = Math.min(0.68, (availableWidth * 0.9) / naturalWidth);
        const targetCenterX = leftMargin + availableWidth / 2;
        const targetX = targetCenterX - vw / 2;
        return { x: targetX, scale: dockedScale };
      };

      // 1. adstudioX glides cleanly to left safe zone, 3-column collage glides in on right
      tl.to(
        titleWrapper,
        {
          x: () => getDockedTitleLayout().x,
          scale: () => getDockedTitleLayout().scale,
          duration: 2.5,
          ease: "power2.out",
        },
        0
      ).to(
        collageWrapper,
        {
          xPercent: 0,
          opacity: 1,
          duration: 2.5,
          ease: "power2.out",
        },
        0
      );

      // 2. STICK & PAUSE in this side-by-side view
      tl.to({}, { duration: 1.5 });

      // 3. Warm orange-ivory circle starts in the center of the screen right over this view
      tl.fromTo(
        morphShape,
        {
          width: 0,
          height: 0,
          borderRadius: "50%",
          autoAlpha: 0,
          scale: 0,
        },
        {
          width: "220px",
          height: "220px",
          borderRadius: "50%",
          autoAlpha: 1,
          scale: 1,
          duration: 2,
          ease: "power2.out",
        }
      );

      // 4. Circle morphs into a rounded rectangle in the center
      tl.to(morphShape, {
        width: "74vw",
        height: "54vh",
        borderRadius: "36px",
        duration: 2,
        ease: "power2.inOut",
      });

      // 5. Rounded rectangle expands to 100vw x 100vh covering the entire screen
      tl.to(morphShape, {
        width: "100vw",
        height: "100vh",
        borderRadius: "0px",
        duration: 2,
        ease: "power2.inOut",
      });

      // 6. ONLY after the showcase fully covers the screen, reveal Social Media info & 3D Carousel
      tl.fromTo(
        blackContent,
        {
          autoAlpha: 0,
          y: 35,
          pointerEvents: "none",
        },
        {
          autoAlpha: 1,
          y: 0,
          pointerEvents: "auto",
          duration: 2,
          ease: "power2.out",
        }
      );

      // 7. STICK & PAUSE on Image 1 so user can explore 3D carousel
      tl.to({}, { duration: 3.5 });

      // ScrollTrigger for Light Social Media Connect Section directly after showcase
      ScrollTrigger.create({
        trigger: "#connect",
        start: "top 70px",
        end: "bottom 70px",
        onEnter: () => setIsDarkNav(false),
        onEnterBack: () => setIsDarkNav(false),
        onLeaveBack: () => setIsDarkNav(true),
      });

      // ScrollTrigger for Footer (White & Orange Light)
      ScrollTrigger.create({
        trigger: "#contact",
        start: "top 70px",
        onEnter: () => setIsDarkNav(false),
        onLeaveBack: () => setIsDarkNav(false),
      });
    }, container);

    return () => ctx.revert();
  }, []);

  return (
    <FontStyle>
      <SmoothScroll>
        <main className="relative min-h-screen w-full bg-white text-[#141210] selection:bg-orange-100 selection:text-orange-950">
        {/* Minimal Editorial Navigation with dynamic White & Orange theme */}
        <Navbar isDark={isDarkNav} />

        {/* ============================================================
            MAIN PINNED GSAP STAGE:
            - Starts with adstudioX centered on pure crisp white
            - Scrolls & sticks into side-by-side view (adstudioX left, collage right)
            - Warm orange-ivory circle emerges in center, morphs to rectangle, covers screen
            - Inside showcase screen: Left Social Media Info + Right 3D Carousel
           ============================================================ */}
        <section
          id="top"
          ref={containerRef}
          className="relative h-[520vh] w-full bg-white"
        >
          {/* Scroll anchor placed at the exact scrub offset where the full showcase opens */}
          <div
            id="showcase"
            aria-hidden="true"
            className="absolute top-[74%] left-0 w-px h-px pointer-events-none"
          />

          {/* Sticky Viewport Window */}
          <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center select-none bg-white">
            <div className="relative w-full h-full max-w-[1700px] mx-auto px-6 sm:px-10 lg:px-16 flex items-center justify-center overflow-hidden">
              
              {/* 1. Left Brand Title: adstudioX */}
              <div
                ref={titleWrapperRef}
                className="absolute z-20 will-change-transform flex items-center justify-center pointer-events-auto"
              >
                <AdstudioXText />
              </div>

              {/* 2. Right Media Collage: 3-column auto-scrolling loop */}
              <div
                ref={collageWrapperRef}
                className="absolute right-4 sm:right-8 lg:right-12 w-[92vw] md:w-[46vw] lg:w-[45vw] max-w-[740px] z-10 will-change-transform pointer-events-auto"
              >
                <MediaCollageGrid />
              </div>

              {/* 3. Morphing Warm Orange-Ivory Showcase Stage (no inline size styles so React re-renders never reset GSAP) */}
              <div
                ref={morphShapeRef}
                className="absolute z-40 w-0 h-0 rounded-full opacity-0 bg-gradient-to-br from-[#FFF6ED] via-[#FFFFFF] to-[#FFEDD5] border border-orange-200/80 shadow-[0_30px_90px_-15px_rgba(234,88,12,0.22)] flex items-center justify-center overflow-hidden will-change-transform"
              >
                {/* Ambient warm orange editorial light glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-32 -right-32 w-[520px] h-[520px] rounded-full bg-orange-400/15 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-32 -left-24 w-[420px] h-[420px] rounded-full bg-orange-300/15 blur-3xl"
                />

                {/* Content: Fixed w-screen h-screen shrink-0 prevents squishing/wrapping; autoAlpha keeps hidden during circle morph */}
                <div
                  ref={blackContentRef}
                  className="opacity-0 invisible w-screen h-screen shrink-0 flex items-center justify-center z-10 text-[#141210] will-change-transform"
                >
                  <div className="w-full h-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 flex flex-col lg:flex-row items-center justify-between gap-8 sm:gap-12 pt-24 sm:pt-28 pb-10 sm:pb-12">
                  {/* Left Side: Social Media Information */}
                  <div className="w-full lg:w-1/2 flex flex-col justify-center space-y-6 text-left">
                    <h2 className="font-sans text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-[-0.03em] text-[#141210] leading-[1.08]">
                      Engineered for <br className="hidden sm:inline" />
                      <span className="italic font-bold text-[#EA580C]">Social Dominance.</span>
                    </h2>

                    <p className="text-sm sm:text-base text-stone-600 font-normal leading-relaxed max-w-lg">
                      We craft high-converting short-form cinema, viral creator campaigns,
                      and luxury aesthetics for brands looking to lead the cultural zeitgeist on
                      Instagram, TikTok, and YouTube.
                    </p>

                    {/* Key Social Media Metrics */}
                    <div className="grid grid-cols-3 gap-4 pt-4 border-t border-orange-200/80 max-w-lg">
                      <div>
                        <span className="block font-sans text-2xl sm:text-3xl font-bold text-[#141210] tracking-tight">
                          500M+
                        </span>
                        <span className="text-[10px] font-mono tracking-wider text-stone-500 uppercase">
                          Views Generated
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-2xl sm:text-3xl font-bold text-[#EA580C] tracking-tight">
                          94.8%
                        </span>
                        <span className="text-[10px] font-mono tracking-wider text-stone-500 uppercase">
                          Retention Rate
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-2xl sm:text-3xl font-bold text-[#141210] tracking-tight">
                          68+
                        </span>
                        <span className="text-[10px] font-mono tracking-wider text-stone-500 uppercase">
                          Viral Campaigns
                        </span>
                      </div>
                    </div>

                    {/* Integrated Kinetic Light Shimmer Button */}
                    <div className="pt-2 w-fit">
                      <ShimmerButton>
                        START A CAMPAIGN
                      </ShimmerButton>
                    </div>
                  </div>

                  {/* Right Side: 3D Carousel (auto-spinning & cursor catch) */}
                  <div className="w-full lg:w-1/2 h-[380px] sm:h-[460px] lg:h-[520px] flex items-center justify-center relative">
                    <ThreeDCarousel />
                  </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* ============================================================
            SOCIAL MEDIA CONNECT HUB SECTION:
            - Placed right after the Showcase stage (Image 2)
            - Unified channel arch + interactive grid revealing social icons on cursor move
           ============================================================ */}
        <SocialMediaConnect />

        {/* ============================================================
            OUR SERVICES HORIZONTAL STACKING SECTION:
            - Pinned 4-slide accordion sliding right-to-left on scroll
            - Connecting all social media platforms in one studio
           ============================================================ */}
        <ServicesStackSection />

        {/* Testimonials Arch Mosaic & Client Reviews */}
        <TestimonialsSection />

        {/* Ready-to-Elevate CTA Banner with Floating Creator Portraits */}
        <CtaSection />

        {/* Unique Architectural White & Orange Interactive Footer */}
        <FooterSection />
      </main>
    </SmoothScroll>
    </FontStyle>
  );
}
