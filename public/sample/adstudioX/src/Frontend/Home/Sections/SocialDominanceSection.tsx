"use client";

import React from "react";
import Image from "next/image";
import { motion } from "motion/react";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

const LEFT_SIDE_IMAGES = [
  {
    id: "sd-l1",
    src: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[3/4]",
  },
  {
    id: "sd-l2",
    src: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[4/5]",
  },
  {
    id: "sd-l3",
    src: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[3/4]",
  },
  {
    id: "sd-l4",
    src: "https://images.unsplash.com/photo-1488161628813-04466f872be2?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[4/5]",
  },
];

const RIGHT_SIDE_IMAGES = [
  {
    id: "sd-r1",
    src: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[3/4]",
  },
  {
    id: "sd-r2",
    src: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[4/5]",
  },
  {
    id: "sd-r3",
    src: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[3/4]",
  },
  {
    id: "sd-r4",
    src: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=600&q=80",
    aspect: "aspect-[4/5]",
  },
];

function SideScrollColumn({
  images,
  direction,
  side,
}: {
  images: Array<{ id: string; src: string; aspect: string }>;
  direction: "up" | "down";
  side: "left" | "right";
}) {
  const doubled = [...images, ...images];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none hidden lg:block absolute top-0 bottom-0 ${
        side === "left" ? "left-4 xl:left-10" : "right-4 xl:right-10"
      } w-44 xl:w-52 overflow-hidden z-[5]`}
      style={{
        maskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        WebkitMaskImage:
          "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
      }}
    >
      <motion.div
        className="flex flex-col gap-4 py-2"
        animate={{
          y: direction === "up" ? ["0%", "-50%"] : ["-50%", "0%"],
        }}
        transition={{
          repeat: Infinity,
          ease: "linear",
          duration: 24,
        }}
      >
        {doubled.map((img, idx) => (
          <div
            key={`${img.id}-${idx}`}
            className={`relative w-full ${img.aspect} rounded-2xl overflow-hidden border border-orange-200/70 shadow-sm opacity-80`}
          >
            <Image
              src={img.src}
              alt=""
              fill
              sizes="(max-width: 1280px) 176px, 208px"
              className="object-cover"
            />
            <div
              className={`absolute inset-0 ${
                side === "left"
                  ? "bg-gradient-to-r from-transparent via-transparent to-[#FFF6ED]/70"
                  : "bg-gradient-to-l from-transparent via-transparent to-[#FFF6ED]/70"
              }`}
            />
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export default function SocialDominanceSection(): React.ReactElement {
  return (
    <section className="relative w-full bg-gradient-to-br from-[#FFF6ED] via-[#FFFFFF] to-[#FFEDD5] border-t border-orange-200/80 py-24 sm:py-32 px-6 sm:px-10 text-[#141210] overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -right-32 w-[520px] h-[520px] rounded-full bg-orange-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-24 w-[420px] h-[420px] rounded-full bg-orange-300/15 blur-3xl"
      />

      {/* Left & Right Animated Vertical Image Columns */}
      <SideScrollColumn images={LEFT_SIDE_IMAGES} direction="up" side="left" />
      <SideScrollColumn images={RIGHT_SIDE_IMAGES} direction="down" side="right" />

      <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center justify-center text-center space-y-6 sm:space-y-7">
        <h2 className="font-sans text-4xl sm:text-6xl lg:text-[68px] font-semibold tracking-[-0.03em] text-[#141210] leading-[1.06]">
          Engineered for <br className="hidden sm:inline" />
          <span className="italic font-bold text-[#EA580C]">Social Dominance.</span>
        </h2>

        <p className="text-sm sm:text-base lg:text-lg text-stone-600 font-normal leading-relaxed max-w-xl mx-auto">
          We craft high-converting short-form cinema, viral creator campaigns,
          and luxury aesthetics for brands looking to lead the cultural zeitgeist on
          Instagram, TikTok, and YouTube.
        </p>

        {/* Key Social Media Metrics */}
        <div className="w-full max-w-xl grid grid-cols-3 gap-4 sm:gap-8 pt-6 border-t border-orange-200/80">
          <div>
            <span className="block font-sans text-2xl sm:text-4xl font-bold text-[#141210] tracking-tight">
              500M+
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono tracking-wider text-stone-500 uppercase">
              Views Generated
            </span>
          </div>
          <div>
            <span className="block font-sans text-2xl sm:text-4xl font-bold text-[#EA580C] tracking-tight">
              94.8%
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono tracking-wider text-stone-500 uppercase">
              Retention Rate
            </span>
          </div>
          <div>
            <span className="block font-sans text-2xl sm:text-4xl font-bold text-[#141210] tracking-tight">
              68+
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono tracking-wider text-stone-500 uppercase">
              Viral Campaigns
            </span>
          </div>
        </div>

        {/* Integrated Kinetic Light Shimmer Button */}
        <div className="pt-2">
          <ShimmerButton>
            START A CAMPAIGN
          </ShimmerButton>
        </div>
      </div>
    </section>
  );
}
