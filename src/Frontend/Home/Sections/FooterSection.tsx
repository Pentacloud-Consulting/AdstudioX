"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowUpRight, ArrowUp } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const BRAND_CHARS = [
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

const NAV_LINKS = [
  { label: "About Us", href: "/#showcase" },
  { label: "Social Connect", href: "/#connect" },
  { label: "Our Services", href: "/#services" },
  { label: "Blog", href: "/#testimonials" },
];

const CONTACT_LINKS = [
  { label: "Contact", href: "/contact" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
  { label: "Data Deletion", href: "/data-deletion" },
];

const SOCIAL_LINKS = [
  { label: "Instagram", handle: "@adstudiox", href: "#" },
  { label: "LinkedIn", handle: "adstudioX", href: "#" },
];

const STUDIO_ZONES = [
  { city: "India", code: "IND", tz: "Asia/Kolkata" },
  { city: "UAE Dubai", code: "DXB", tz: "Asia/Dubai" },
  { city: "Qatar", code: "QAT", tz: "Asia/Qatar" },
];

export default function FooterSection() {
  const router = useRouter();
  const footerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const [studioTimes, setStudioTimes] = useState<Record<string, string>>({});

  // Live ticking studio clocks (client-only to stay SSR hydration safe)
  useEffect(() => {
    const updateTimes = () => {
      const next: Record<string, string> = {};
      STUDIO_ZONES.forEach((zone) => {
        next[zone.code] = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone.tz,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date());
      });
      setStudioTimes(next);
    };

    updateTimes();
    const timer = setInterval(updateTimes, 30000);
    return () => clearInterval(timer);
  }, []);

  // GSAP ScrollTrigger staggered wordmark rise + grid reveal
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const footer = footerRef.current;
    const wordmark = wordmarkRef.current;
    if (!footer || !wordmark) return;

    const ctx = gsap.context(() => {
      gsap.from(".footer-stagger", {
        scrollTrigger: {
          trigger: footer,
          start: "top 82%",
          toggleActions: "play none none reverse",
        },
        y: 28,
        opacity: 0,
        stagger: 0.08,
        duration: 0.8,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      gsap.from(".footer-letter", {
        scrollTrigger: {
          trigger: wordmark,
          start: "top 95%",
          toggleActions: "play none none reverse",
        },
        yPercent: 105,
        opacity: 0,
        stagger: 0.045,
        duration: 0.9,
        ease: "power4.out",
        clearProps: "transform,opacity",
      });
    }, footer);

    return () => ctx.revert();
  }, []);

  const handleScrollLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (href.startsWith("#") || href.startsWith("/#")) {
      const hash = href.slice(href.indexOf("#"));
      if (window.location.pathname === "/") {
        e.preventDefault();
        if (hash === "#top") {
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
        return;
      }
      e.preventDefault();
      router.push(href.startsWith("/") ? href : `/${href}`);
    }
  };

  return (
    <footer
      id="contact"
      ref={footerRef}
      className="relative w-full overflow-hidden bg-gradient-to-b from-white via-[#FFFBF7] to-[#FFF4E8] text-[#141210] border-t border-orange-200/80 pt-12 sm:pt-16 pb-5 font-sans select-none"
    >
      <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-10 lg:px-12">
        {/* ============================================================
            TOP STAGE: Headline + Clean Direct Inquiry Card
           ============================================================ */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pb-10 sm:pb-12">
          {/* Left: Collaboration Statement */}
          <div className="lg:col-span-7 space-y-5">
            <h2 className="footer-stagger text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-[-0.035em] text-[#141210] leading-[1.03] max-w-2xl">
              Let&apos;s shape your next{" "}
              <span className="italic font-bold text-[#EA580C]">visual era.</span>
            </h2>

            <p className="footer-stagger text-sm sm:text-base text-stone-600 font-normal leading-relaxed max-w-xl">
              Partner with adstudioX to unify your short-form cinema, creator
              syndication, and cross-platform social growth under one creative engine.
            </p>
          </div>

          {/* Right: Clean Modern SaaS Direct Inquiry Action Card */}
          <div className="footer-stagger lg:col-span-5 flex lg:justify-end items-center">
            <Link
              href="/contact"
              aria-label="Start a campaign with adstudioX"
              className="group relative w-full max-w-[320px] rounded-2xl bg-white border border-orange-200/80 p-6 shadow-[0_14px_38px_-14px_rgba(234,88,12,0.12)] hover:border-[#EA580C]/70 hover:shadow-[0_20px_48px_-12px_rgba(234,88,12,0.2)] hover:-translate-y-1 transition-all duration-300 flex items-center justify-between gap-4 cursor-pointer"
            >
              <div>
                <span className="block text-[10px] font-semibold tracking-[0.18em] uppercase text-[#EA580C] mb-1.5">
                  Studio Brief
                </span>
                <span className="block text-lg font-semibold tracking-tight text-[#141210] group-hover:text-[#EA580C] transition-colors">
                  Start a Campaign
                </span>
                <span className="block text-xs text-stone-500 mt-1">
                  Creative direction &amp; social cinema
                </span>
              </div>

              <span className="relative shrink-0 w-11 h-11 rounded-full bg-orange-50 border border-orange-200/80 flex items-center justify-center overflow-hidden transition-all duration-300 group-hover:bg-[#EA580C] group-hover:border-[#EA580C] group-hover:shadow-[0_0_20px_rgba(234,88,12,0.4)]">
                <ArrowUpRight className="w-4 h-4 text-[#EA580C] transition-transform duration-300 ease-out group-hover:translate-x-9 group-hover:-translate-y-9 group-hover:text-white" />
                <ArrowUpRight
                  aria-hidden="true"
                  className="w-4 h-4 text-white absolute -translate-x-9 translate-y-9 transition-transform duration-300 ease-out group-hover:translate-x-0 group-hover:translate-y-0"
                />
              </span>
            </Link>
          </div>
        </div>

        {/* ============================================================
            MIDDLE ARCHITECTURE GRID: Links, Contact, Socials & Clocks
           ============================================================ */}
        <div className="footer-stagger grid grid-cols-2 lg:grid-cols-4 gap-8 py-8 border-y border-orange-200/70">
          {/* Navigation */}
          <div>
            <span className="block text-[11px] font-semibold tracking-[0.16em] uppercase text-[#EA580C] mb-4">
              Navigation
            </span>
            <ul className="space-y-2.5">
              {NAV_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={(e) => handleScrollLink(e, item.href)}
                    className="inline-flex items-center text-sm text-stone-700 hover:text-[#EA580C] hover:translate-x-1 transition-all duration-200"
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact & Legal */}
          <div>
            <span className="block text-[11px] font-semibold tracking-[0.16em] uppercase text-[#EA580C] mb-4">
              Contact
            </span>
            <ul className="space-y-2.5">
              {CONTACT_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={(e) => handleScrollLink(e, item.href)}
                    className="inline-flex items-center text-sm text-stone-700 hover:text-[#EA580C] hover:translate-x-1 transition-all duration-200"
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Social Platforms */}
          <div>
            <span className="block text-[11px] font-semibold tracking-[0.16em] uppercase text-[#EA580C] mb-4">
              Channels
            </span>
            <ul className="space-y-2.5">
              {SOCIAL_LINKS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="group/social flex items-center justify-between max-w-[190px] text-sm text-stone-700 hover:text-[#EA580C] transition-colors"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-stone-300 group-hover/social:text-[#EA580C] group-hover/social:translate-x-0.5 group-hover/social:-translate-y-0.5 transition-all" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Live Global Hub Clocks */}
          <div>
            <span className="block text-[11px] font-semibold tracking-[0.16em] uppercase text-[#EA580C] mb-4">
              Global Hubs
            </span>
            <div className="space-y-2.5">
              {STUDIO_ZONES.map((zone) => (
                <div
                  key={zone.code}
                  className="flex items-center justify-between max-w-[200px] text-sm border-b border-orange-100/70 pb-1.5 last:border-b-0"
                >
                  <span className="text-stone-700 font-medium">{zone.city}</span>
                  <span className="text-xs font-semibold tabular-nums text-stone-500">
                    {studioTimes[zone.code] || "00:00"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ============================================================
            UTILITY BAR + MONUMENTAL SCROLL-REVEAL BRAND WORDMARK
           ============================================================ */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 pb-2 text-xs text-stone-500">
          <div>
            © 2026 Pentalcloud Consulting. All rights reserved.{" "}
            <span aria-hidden="true" className="text-orange-400 mx-1">
              ·
            </span>{" "}
            AdstudioX.com
          </div>

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="group/top inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-orange-200/80 hover:border-[#EA580C] text-[#141210] hover:text-[#EA580C] font-medium transition-all duration-200 cursor-pointer"
          >
            <span>Back to top</span>
            <ArrowUp className="w-3.5 h-3.5 transition-transform duration-200 group-hover/top:-translate-y-0.5" />
          </button>
        </div>

        {/* Oversized Kinetic Rising Signature Wordmark */}
        <div
          ref={wordmarkRef}
          className="w-full overflow-hidden pt-4 pb-2 flex items-center justify-center"
        >
          <div className="flex items-baseline justify-center tracking-[-0.045em] leading-[0.86] text-[17vw] sm:text-[15.5vw] lg:text-[13.5rem] font-semibold">
            {BRAND_CHARS.map((item, idx) => (
              <motion.span
                key={`footer-char-${idx}`}
                whileHover={{ y: -14, scale: 1.06 }}
                transition={{ type: "spring", stiffness: 420, damping: 18 }}
                className={`footer-letter inline-block cursor-pointer will-change-transform transition-colors duration-200 ${
                  item.isX
                    ? "font-extrabold text-[#EA580C] hover:text-[#141210] ml-0.5"
                    : "text-[#141210] hover:text-[#EA580C]"
                }`}
              >
                {item.char}
              </motion.span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
