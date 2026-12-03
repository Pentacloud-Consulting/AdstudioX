'use client';

import React, { useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface ShimmerButtonProps {
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export default function ShimmerButton({
  children = 'Start a Campaign',
  className = '',
  onClick,
}: ShimmerButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setCoords({ x, y });
  };

  return (
    <div className={`inline-flex items-center justify-center font-sans ${className}`}>
      <style>{`
        @property --border-angle {
          syntax: '<angle>';
          initial-value: 0deg;
          inherits: false;
        }

        @keyframes border-orbit {
          to {
            --border-angle: 360deg;
          }
        }

        @keyframes sheen-glide {
          0% {
            transform: translateX(-140%) skewX(-20deg);
          }
          45%, 100% {
            transform: translateX(240%) skewX(-20deg);
          }
        }
      `}</style>

      <button
        ref={buttonRef}
        type="button"
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="group relative inline-flex items-center justify-center rounded-full p-[1px] cursor-pointer focus:outline-none transition-transform duration-300 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
      >
        {/* Subtle warm orange ambient under-glow */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full bg-orange-500/20 blur-xl opacity-35 group-hover:opacity-85 transition-opacity duration-500"
        />

        {/* Animated hairline specular orange rim */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              'conic-gradient(from var(--border-angle), rgba(234,88,12,0.14) 0deg, rgba(251,146,60,0.22) 200deg, rgba(234,88,12,0.95) 270deg, rgba(255,237,213,0.95) 295deg, rgba(234,88,12,0.14) 360deg)',
            animation: 'border-orbit 4s linear infinite',
          }}
        />

        {/* Core crisp white glass pill */}
        <span className="relative z-10 inline-flex items-center gap-4 rounded-full bg-white/95 pl-7 pr-2.5 py-2.5 overflow-hidden backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_28px_-8px_rgba(234,88,12,0.2),0_2px_8px_-2px_rgba(20,18,16,0.06)] transition-colors duration-500 group-hover:bg-[#FFF9F4]">
          {/* Pointer-tracking warm tangerine spotlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: isHovered ? 1 : 0,
              background: `radial-gradient(125px circle at ${coords.x}% ${coords.y}%, rgba(249, 115, 22, 0.14), transparent 70%)`,
            }}
          />

          {/* Subtle periodic diagonal glass sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-orange-200/40 to-transparent"
            style={{
              animation: 'sheen-glide 5.5s ease-in-out infinite',
            }}
          />

          {/* Rolling dual-layer typography (Modern SaaS Plus Jakarta Sans) */}
          <span className="relative z-10 inline-block h-4 overflow-hidden text-[11px] font-sans font-semibold tracking-[0.14em] uppercase">
            <span className="flex flex-col transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1/2">
              <span className="h-4 leading-4 flex items-center text-[#141210]">
                {children}
              </span>
              <span
                aria-hidden="true"
                className="h-4 leading-4 flex items-center text-[#EA580C]"
              >
                {children}
              </span>
            </span>
          </span>

          {/* Kinetic orange arrow capsule */}
          <span className="relative z-10 flex items-center justify-center w-8 h-8 rounded-full bg-orange-50 border border-orange-200/90 text-[#EA580C] overflow-hidden transition-all duration-[400ms] ease-out group-hover:bg-[#EA580C] group-hover:border-[#EA580C] group-hover:text-white group-hover:shadow-[0_0_18px_rgba(234,88,12,0.45)]">
            <ArrowUpRight className="w-4 h-4 transition-transform duration-300 ease-out group-hover:translate-x-5 group-hover:-translate-y-5" />
            <ArrowUpRight
              aria-hidden="true"
              className="w-4 h-4 absolute -translate-x-5 translate-y-5 transition-transform duration-300 ease-out group-hover:translate-x-0 group-hover:translate-y-0"
            />
          </span>
        </span>
      </button>
    </div>
  );
}

