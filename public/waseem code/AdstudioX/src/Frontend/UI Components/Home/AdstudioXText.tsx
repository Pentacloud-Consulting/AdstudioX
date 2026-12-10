"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, MotionValue } from "motion/react";

interface AdstudioXTextProps {
  scale?: MotionValue<number> | number;
  className?: string;
  animateEntrance?: boolean;
  autoWaveOnMount?: boolean;
}

const characters = [
  { char: "a", isX: false },
  { char: "d", isX: false },
  { char: "s", isX: false },
  { char: "t", isX: false },
  { char: "u", isX: false },
  { char: "d", isX: false },
  { char: "i", isX: false },
  { char: "o", isX: false },
  { char: "X", isX: true },
];

export default function AdstudioXText({
  scale,
  className = "",
  animateEntrance = true,
  autoWaveOnMount = true,
}: AdstudioXTextProps) {
  const [activeWaveIdx, setActiveWaveIdx] = useState<number | null>(null);
  const waveCancelledRef = useRef(false);

  // Sweep across "a-d-s-t-u-d-i-o-X" on load/refresh/return before the 2s hero auto-scroll
  useEffect(() => {
    if (!autoWaveOnMount || typeof window === "undefined") return;
    if (window.location.hash) return;

    waveCancelledRef.current = false;
    const timers: number[] = [];
    const startDelayMs = 350;
    const stepMs = 120;
    const holdTailMs = 220;

    characters.forEach((_, idx) => {
      const t = window.setTimeout(() => {
        if (!waveCancelledRef.current && window.scrollY <= 12) {
          setActiveWaveIdx(idx);
        }
      }, startDelayMs + idx * stepMs);
      timers.push(t);
    });

    const resetTimer = window.setTimeout(() => {
      setActiveWaveIdx(null);
    }, startDelayMs + characters.length * stepMs + holdTailMs);
    timers.push(resetTimer);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      setActiveWaveIdx(null);
    };
  }, [autoWaveOnMount]);

  const handleManualHover = () => {
    if (!waveCancelledRef.current) {
      waveCancelledRef.current = true;
      setActiveWaveIdx(null);
    }
  };

  const lettersContent = (
    <div
      onMouseEnter={handleManualHover}
      className={`relative inline-block whitespace-nowrap select-none ${className}`}
    >
      <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-[8.5rem] xl:text-[10.5rem] font-sans font-semibold tracking-[-0.04em] text-[#141210] leading-none flex items-baseline">
        {characters.map((item, index) => {
          const isAutoLit = activeWaveIdx === index;

          return (
            <motion.span
              key={`char-${item.char}-${index}`}
              initial={{ y: 0, scale: 1 }}
              animate={isAutoLit ? { y: -18, scale: 1.15 } : { y: 0, scale: 1 }}
              whileHover={{
                y: -18,
                scale: 1.15,
              }}
              transition={{
                type: "spring",
                stiffness: 450,
                damping: 17,
                mass: 0.6,
              }}
              className={`inline-block cursor-pointer origin-bottom select-none will-change-transform transition-colors duration-150 ${
                item.isX
                  ? isAutoLit
                    ? "font-sans font-extrabold text-[#141210] hover:text-[#141210] ml-1"
                    : "font-sans font-extrabold text-[#EA580C] hover:text-[#141210] ml-1"
                  : isAutoLit
                  ? "font-sans font-semibold text-[#EA580C] hover:text-[#EA580C]"
                  : "font-sans font-semibold text-[#141210] hover:text-[#EA580C]"
              }`}
            >
              {item.char}
            </motion.span>
          );
        })}
      </h1>
    </div>
  );

  if (!animateEntrance) {
    return (
      <motion.div style={{ scale }} className="flex items-center justify-center origin-center">
        {lettersContent}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 35, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: 0.75,
        ease: [0.16, 1, 0.3, 1],
        delay: 0.05,
      }}
      style={{ scale }}
      className="flex items-center justify-center origin-center"
    >
      {lettersContent}
    </motion.div>
  );
}
