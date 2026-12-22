"use client";

import React, { useRef } from "react";
import { motion, useScroll, useTransform, useSpring } from "motion/react";
import MediaCollageGrid from "@/Frontend/UI Components/Home/MediaCollageGrid";
import AdstudioXText from "@/Frontend/UI Components/Home/AdstudioXText";

export default function HeroShowcaseSection() {
  const containerRef = useRef<HTMLDivElement>(null);

  // Track scroll progress across this 250vh section
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  // Refined spring interpolation for silky-smooth response
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 65,
    damping: 22,
    mass: 0.7,
    restDelta: 0.001,
  });

  // Pure GPU transforms (NO layout-thrashing width changes):
  // 1. adstudioX Title: centered on load (0vw), glides smoothly left to docked position (-25vw)
  const titleX = useTransform(smoothProgress, [0, 0.45], ["0vw", "-25vw"]);
  const titleScale = useTransform(smoothProgress, [0, 0.45], [1, 0.82]);

  // 2. Right Collage: glides in smoothly from off-screen right
  const collageX = useTransform(smoothProgress, [0, 0.45], ["105%", "0%"]);
  const collageOpacity = useTransform(smoothProgress, [0, 0.12, 0.45], [0, 0.5, 1]);

  return (
    <section ref={containerRef} className="relative h-[250vh] w-full bg-brand-light">
      {/* Pinned Viewport Container */}
      <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center select-none bg-brand-light">
        {/* Stage Container */}
        <div className="relative w-full h-full max-w-[1700px] mx-auto px-6 sm:px-10 lg:px-16 flex items-center justify-center overflow-hidden">
          
          {/* Centered Brand Title: glides to the left on scroll */}
          <motion.div
            style={{
              x: titleX,
              scale: titleScale,
            }}
            className="absolute z-20 will-change-transform flex items-center justify-center pointer-events-auto"
          >
            <AdstudioXText />
          </motion.div>

          {/* Right-Side Media Collage: glides in from right on scroll */}
          <motion.div
            style={{
              x: collageX,
              opacity: collageOpacity,
            }}
            className="absolute right-4 sm:right-8 lg:right-14 w-[92vw] sm:w-[50vw] max-w-[820px] z-10 will-change-transform pointer-events-auto"
          >
            <MediaCollageGrid />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
