"use client";

import React from "react";
import Image from "next/image";
import { motion } from "motion/react";

const heroImg = (file: string) =>
  `/images/Hero%20Images/${encodeURIComponent(file)}`;

// Custom adstudioX Hero Collage visuals mapped to their exact aspect ratios
const col1Images = [
  { id: "c1-1", src: heroImg("hero 1 .webp"), aspect: "aspect-[3/4]" },
  { id: "c1-2", src: heroImg("hero 11.webp"), aspect: "aspect-[4/3]" },
  { id: "c1-3", src: heroImg("hero 2.webp"), aspect: "aspect-[3/4]" },
  { id: "c1-4", src: heroImg("hero 10.webp"), aspect: "aspect-[4/5]" },
  { id: "c1-5", src: heroImg("hero 15.webp"), aspect: "aspect-[16/10]" },
  { id: "c1-6", src: heroImg("hero 3.webp"), aspect: "aspect-[3/4]" },
];

const col2Images = [
  { id: "c2-1", src: heroImg("hero 16.webp"), aspect: "aspect-[16/10]" },
  { id: "c2-2", src: heroImg("hero 4.webp"), aspect: "aspect-[3/4]" },
  { id: "c2-3", src: heroImg("hero 18.webp"), aspect: "aspect-[16/9]" },
  { id: "c2-4", src: heroImg("hero 5.webp"), aspect: "aspect-[3/4]" },
  { id: "c2-5", src: heroImg("hero 12.webp"), aspect: "aspect-[4/3]" },
  { id: "c2-6", src: heroImg("hero 6.webp"), aspect: "aspect-[3/4]" },
];

const col3Images = [
  { id: "c3-1", src: heroImg("hero 7.webp"), aspect: "aspect-[3/4]" },
  { id: "c3-2", src: heroImg("hero 13.webp"), aspect: "aspect-[4/3]" },
  { id: "c3-3", src: heroImg("hero 17.webp"), aspect: "aspect-[16/10]" },
  { id: "c3-4", src: heroImg("hero 8.webp"), aspect: "aspect-[3/4]" },
  { id: "c3-5", src: heroImg("hero 14.webp"), aspect: "aspect-[4/3]" },
  { id: "c3-6", src: heroImg("hero 9.webp"), aspect: "aspect-[3/4]" },
];

interface MediaCollageGridProps {
  className?: string;
}

export default function MediaCollageGrid({ className = "" }: MediaCollageGridProps) {
  return (
    <div
      className={`relative w-full h-[76vh] sm:h-[82vh] overflow-hidden rounded-2xl bg-[#FFF8F2]/60 border border-orange-200/60 ${className}`}
      style={{
        maskImage:
          "linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)",
      }}
    >
      <div className="grid grid-cols-3 gap-3 sm:gap-4 h-full w-full px-2 sm:px-3">
        {/* Column 1: Smooth Upward Infinite Scroll */}
        <InfiniteScrollColumn images={col1Images} direction="up" duration={26} />

        {/* Column 2: Smooth Downward Infinite Scroll */}
        <InfiniteScrollColumn images={col2Images} direction="down" duration={30} />

        {/* Column 3: Smooth Upward Infinite Scroll */}
        <InfiniteScrollColumn images={col3Images} direction="up" duration={24} />
      </div>
    </div>
  );
}

function InfiniteScrollColumn({
  images,
  direction,
  duration,
}: {
  images: { id: string; src: string; aspect: string }[];
  direction: "up" | "down";
  duration: number;
}) {
  return (
    <div className="overflow-hidden h-full relative [contain:paint]">
      <motion.div
        animate={{
          y: direction === "up" ? ["0%", "-50%"] : ["-50%", "0%"],
        }}
        transition={{
          duration,
          ease: "linear",
          repeat: Infinity,
        }}
        style={{
          willChange: "transform",
          transform: "translate3d(0, 0, 0)",
        }}
        className="flex flex-col [backface-visibility:hidden] [perspective:1000px]"
      >
        {/* Set 1 */}
        {images.map((item) => (
          <div key={`s1-${item.id}`} className="pb-3 sm:pb-4 w-full">
            <ImageCard item={item} />
          </div>
        ))}

        {/* Set 2 (Exact Duplicate for Pixel-Perfect 0.00px Loop with NO Glitch) */}
        {images.map((item) => (
          <div key={`s2-${item.id}`} className="pb-3 sm:pb-4 w-full" aria-hidden="true">
            <ImageCard item={item} />
          </div>
        ))}
      </motion.div>
    </div>
  );
}

function ImageCard({ item }: { item: { id: string; src: string; aspect: string } }) {
  return (
    <div
      className={`group relative w-full ${item.aspect} overflow-hidden rounded-xl bg-orange-50/70 shadow-sm border border-stone-200/70`}
      style={{
        transform: "translate3d(0, 0, 0)",
        backfaceVisibility: "hidden",
      }}
    >
      <Image
        src={item.src}
        alt="Editorial Visual"
        fill
        sizes="(max-width: 768px) 33vw, 300px"
        priority
        unoptimized
        loading="eager"
        decoding="sync"
        className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
      />
    </div>
  );
}
