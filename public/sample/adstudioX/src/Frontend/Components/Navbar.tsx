"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

interface NavSubOption {
  label: string;
  subtitle?: string;
  href: string;
}

interface SwissGridItem {
  num: string;
  title: string;
  description?: string;
  image?: string;
  href?: string;
  options?: NavSubOption[];
}

interface SwissGridProps {
  brandName?: string;
  items?: SwissGridItem[];
  isDark?: boolean;
  backgroundColor?: string;
  headerBorderColor?: string;
  brandColor?: string;
  hamburgerColor?: string;
  menuBgColor?: string;
  menuBorderColor?: string;
  menuTop?: string;
  menuHeight?: string;
  animationDuration?: number;
  animationEase?: [number, number, number, number] | "linear" | "easeIn" | "easeOut" | "easeInOut" | "circIn" | "circOut" | "circInOut" | "backIn" | "backOut" | "backInOut" | "anticipate";
}

const DEFAULT_NAV_ITEMS: SwissGridItem[] = [
  {
    num: "01",
    title: "Home",
    description: "Brand showcase, editorial cinema reels, and studio philosophy.",
    image:
      "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=600",
    href: "/#top",
    options: [
      { label: "About Us", subtitle: "3D cinema reel showcase", href: "/#showcase" },
      { label: "Social Connect", subtitle: "Unified social platform hub", href: "/#connect" },
    ],
  },
  {
    num: "02",
    title: "Services",
    description: "Short-form production, creator campaigns, and growth systems.",
    image:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=600",
    href: "/#services",
    options: [
      { label: "Our Services", subtitle: "Short-form production & growth", href: "/#services" },
    ],
  },
  {
    num: "03",
    title: "Blogs",
    description: "Creative dispatches, algorithm notes, and campaign studies.",
    image:
      "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&q=80&w=600",
    href: "/#testimonials",
    options: [
      { label: "Blog", subtitle: "Brands & creator reviews", href: "/#testimonials" },
    ],
  },
  {
    num: "04",
    title: "Contact",
    description: "Commission new work, studio partnerships, and global inquiries.",
    image:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=600",
    href: "/contact",
    options: [
      { label: "Contact", subtitle: "Start a campaign brief", href: "/contact" },
      { label: "Privacy Policy", subtitle: "Data collection & privacy standards", href: "/privacy" },
      { label: "Terms of Service", subtitle: "Studio terms & engagement rules", href: "/terms" },
      { label: "Data Deletion", subtitle: "Remove connected account data", href: "/data-deletion" },
    ],
  },
];

const Navbar: React.FC<SwissGridProps> = ({
  items = DEFAULT_NAV_ITEMS,
  isDark = false,
  backgroundColor,
  headerBorderColor,
  brandColor,
  hamburgerColor,
  menuBgColor,
  menuBorderColor,
  menuTop = "100%",
  menuHeight = "480px",
  animationDuration = 0.4,
  animationEase = "easeOut",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  // Close mega menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setIsOpen(false);

    if (href === "/" || href.startsWith("#") || href.startsWith("/#")) {
      const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "#top";
      if (window.location.pathname === "/") {
        e.preventDefault();
        if (hash === "#top") {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        const target = document.querySelector(hash);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }
  };

  // Dynamic White & Orange light theme resolution
  const activeBrandColor = brandColor || "#141210";
  const activeBrandXColor = isDark ? "#F97316" : "#EA580C";
  const activeHamburgerColor = hamburgerColor || (isDark ? "#EA580C" : "#141210");
  const activeHeaderBorder =
    headerBorderColor ||
    (isDark ? "rgba(234, 88, 12, 0.24)" : "rgba(20, 18, 16, 0.08)");
  const activeNavBg =
    backgroundColor ||
    (isDark ? "rgba(255, 247, 237, 0.88)" : "rgba(255, 255, 255, 0.82)");

  // Mega menu drawer dynamic colors (Clean White & Orange Light)
  const activeMenuBg = menuBgColor || "#FFFFFF";
  const activeMenuBorder = menuBorderColor || "rgba(234, 88, 12, 0.14)";

  return (
    <nav
      ref={navRef}
      className="fixed top-0 left-0 w-full z-50 font-sans transition-all duration-500 ease-out select-none"
      style={{
        backgroundColor: isOpen ? activeMenuBg : activeNavBg,
        color: activeBrandColor,
      }}
    >
      <div
        className="w-full flex justify-between items-center px-6 sm:px-10 lg:px-12 py-4 border-b backdrop-blur-md transition-colors duration-500 ease-out"
        style={{ borderColor: activeHeaderBorder }}
      >
        {/* Brand Identity */}
        <Link
          href="/"
          onClick={(e) => handleNavClick(e, "#top")}
          className="flex items-center gap-2 group shrink-0"
        >
          <span
            className="text-2xl font-sans tracking-[-0.04em] font-bold transition-colors duration-500 ease-out"
            style={{ color: activeBrandColor }}
          >
            a
            <span
              className="font-extrabold"
              style={{
                color: activeBrandXColor,
                textShadow: isDark ? "0 0 16px rgba(234, 88, 12, 0.35)" : "none",
              }}
            >
              X
            </span>
          </span>
          <span
            className="text-2xl font-sans tracking-[-0.03em] font-semibold transition-colors duration-500 ease-out group-hover:opacity-90"
            style={{ color: activeBrandColor }}
          >
            adstudio
            <span
              className="font-sans font-extrabold ml-0.5 transition-all duration-500 ease-out group-hover:scale-110 inline-block"
              style={{
                color: activeBrandXColor,
                textShadow: isDark ? "0 0 16px rgba(234, 88, 12, 0.35)" : "none",
              }}
            >
              X
            </span>
          </span>
        </Link>

        {/* Right Actions: Login Button before Hamburger Menu Toggle */}
        <div className="flex items-center gap-3.5 sm:gap-4">
          <Link
            href="/login"
            onClick={() => setIsOpen(false)}
            className={`inline-flex items-center justify-center px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold tracking-wide border transition-all duration-300 ${
              isDark
                ? "bg-white/95 text-[#141210] border-orange-300/70 hover:bg-[#EA580C] hover:text-white hover:border-[#EA580C]"
                : "bg-white text-[#141210] border-orange-200/85 hover:border-[#EA580C] hover:text-[#EA580C] hover:bg-[#FFF9F4]"
            } shadow-[0_4px_14px_rgba(234,88,12,0.08)]`}
          >
            Login
          </Link>

          <button
            onClick={() => setIsOpen(!isOpen)}
            className="w-8 h-8 flex flex-col justify-center gap-1.5 group cursor-pointer focus:outline-none p-1 -m-1 rounded-md transition-transform duration-200 active:scale-95"
            aria-label="Toggle Navigation"
          >
            <span
              className="h-0.5 w-full transition-all duration-300 origin-center"
              style={{
                backgroundColor: activeHamburgerColor,
                transform: isOpen ? "rotate(45deg) translateY(0.5rem)" : "none",
              }}
            />
            <span
              className="h-0.5 w-full transition-all duration-300"
              style={{
                backgroundColor: activeHamburgerColor,
                opacity: isOpen ? 0 : 1,
              }}
            />
            <span
              className="h-0.5 w-full transition-all duration-300 origin-center"
              style={{
                backgroundColor: activeHamburgerColor,
                transform: isOpen ? "rotate(-45deg) translateY(-0.5rem)" : "none",
              }}
            />
          </button>
        </div>
      </div>

      {/* Full 4-Column Editorial Mega Menu Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ duration: animationDuration, ease: animationEase }}
            className="absolute left-0 w-full z-50 border-b shadow-2xl transition-colors duration-500 ease-out overflow-y-auto max-h-[82vh]"
            style={{
              top: menuTop,
              minHeight: menuHeight,
              backgroundColor: activeMenuBg,
              borderColor: activeMenuBorder,
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 h-full min-h-[440px]">
              {items.map((item) => (
                <div
                  key={item.num}
                  className="border-r border-b lg:border-b-0 p-7 sm:p-9 group relative flex flex-col justify-between overflow-hidden transition-colors duration-300 bg-white hover:bg-[#16110D]"
                  style={{
                    borderColor: activeMenuBorder,
                  }}
                >
                  {item.image && (
                    <div className="absolute inset-0 pointer-events-none overflow-hidden">
                      <div
                        className="absolute inset-0 bg-cover bg-center opacity-0 group-hover:opacity-55 scale-100 group-hover:scale-105 transition-all duration-700 ease-out"
                        style={{ backgroundImage: `url(${item.image})` }}
                      />
                      {/* Warm editorial vignette ensures crisp contrast */}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#140E0A]/95 via-[#1C120C]/70 to-[#140E0A]/45 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                    </div>
                  )}

                  {/* Top Identity & Editorial Copy */}
                  <div className="relative z-10">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-semibold tracking-[0.22em] uppercase transition-colors duration-300 text-[#EA580C] group-hover:text-orange-300">
                        {item.num}
                      </span>
                    </div>

                    <div className="relative mt-6">
                      <Link
                        href={item.href || "/"}
                        onClick={(e) => handleNavClick(e, item.href || "/")}
                        className="inline-flex items-start justify-between w-full group/title"
                      >
                        <h2 className="text-3xl sm:text-4xl font-sans font-semibold tracking-[-0.03em] mb-2.5 transition-colors duration-300 text-[#141210] group-hover:text-white">
                          {item.title}
                        </h2>
                        <ArrowUpRight className="w-7 h-7 opacity-0 group-hover:opacity-100 transition-all duration-300 transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 text-orange-400 shrink-0 mt-1" />
                      </Link>

                      <p className="text-[13px] max-w-[250px] leading-relaxed font-normal text-stone-500 group-hover:text-stone-300 transition-colors duration-300">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  {/* Aligned Architectural Point List (uniform height keeps baseline divider aligned across all 4 columns) */}
                  {item.options && item.options.length > 0 && (
                    <div className="relative z-10 mt-8 pt-4 border-t border-orange-200/60 group-hover:border-white/15 transition-colors duration-300 lg:min-h-[168px]">
                      <ul className="flex flex-col">
                        {item.options.map((opt, idx) => (
                          <li
                            key={opt.label}
                            className="border-b border-stone-100/90 group-hover:border-white/[0.08] last:border-b-0 transition-colors duration-300"
                          >
                            <Link
                              href={opt.href}
                              onClick={(e) => handleNavClick(e, opt.href)}
                              className="group/opt flex items-center justify-between py-2.5 text-[13px] font-sans tracking-wide text-[#141210]/85 group-hover:text-white/90 hover:!text-orange-400 transition-colors duration-200"
                            >
                              <span className="flex items-center gap-2.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] group-hover:bg-orange-400 group-hover/opt:scale-125 transition-all duration-300" />
                                <span className="font-normal group-hover/opt:translate-x-1 transition-transform duration-200">
                                  {opt.label}
                                </span>
                              </span>
                              <span className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-stone-300 group-hover:text-white/30 group-hover/opt:text-orange-300/80 transition-colors">
                                  0{idx + 1}
                                </span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-stone-300 group-hover:text-white/40 group-hover/opt:text-orange-400 group-hover/opt:translate-x-0.5 group-hover/opt:-translate-y-0.5 transition-all duration-200" />
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
