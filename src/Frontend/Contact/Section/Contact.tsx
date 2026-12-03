"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import Navbar from "@/Frontend/Components/Navbar";
import FooterSection from "@/Frontend/Home/Sections/FooterSection";
import ShimmerButton from "@/Frontend/UI Components/Small Components/ShimmerButton";

const HEADLINE_TEXT = "Contact Us";
const SERVICES_LIST = [
  {
    label: "Short-Form Cinema",
    tagline: "4K vertical reels, Shorts & luxury edits",
  },
  {
    label: "Creator Campaigns",
    tagline: "High-retention creator drops & seedings",
  },
  {
    label: "Acoustics & Post",
    tagline: "Sound design, color grading & finishing",
  },
  {
    label: "Unified Social Connect",
    tagline: "Multi-channel publishing, CRM sync & telemetry",
  },
  {
    label: "Full Studio Retainer",
    tagline: "End-to-end monthly production & growth engine",
  },
];

export default function ContactSection() {
  const headlineWrapRef = useRef<HTMLDivElement>(null);
  const serviceDropdownRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pointerXRef = useRef<number | null>(null);
  const scaleYValues = useRef<number[]>(
    Array.from({ length: HEADLINE_TEXT.length }, () => 1)
  );
  const scaleXValues = useRef<number[]>(
    Array.from({ length: HEADLINE_TEXT.length }, () => 1)
  );

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [service, setService] = useState(SERVICES_LIST[0].label);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [subscribe, setSubscribe] = useState(false);
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);

  // Close custom Service dropdown on outside click or Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        serviceDropdownRef.current &&
        !serviceDropdownRef.current.contains(e.target as Node)
      ) {
        setServiceOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setServiceOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  // Smooth spring/lerp loop for cursor-reactive squishy kinetic "Contact Us" letters
  useEffect(() => {
    let rafId = 0;

    const animate = () => {
      const wrap = headlineWrapRef.current;
      const pointerX = pointerXRef.current;
      const wrapWidth = wrap ? wrap.offsetWidth : 900;
      const influenceRadius = Math.max(115, Math.min(240, wrapWidth * 0.22));

      HEADLINE_TEXT.split("").forEach((char, idx) => {
        const el = letterRefs.current[idx];
        if (!el || char === " ") return;

        let targetY = 1;
        let targetX = 1;
        let t = 0;

        if (pointerX !== null) {
          const rect = el.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          const dist = Math.abs(pointerX - centerX);
          const raw = Math.max(0, 1 - dist / influenceRadius);
          // Smoothstep bell curve for fluid rubber compression across neighboring glyphs
          t = raw * raw * (3 - 2 * raw);
          targetY = 1 - t * 0.56;
          targetX = 1 + t * 0.14;
        }

        scaleYValues.current[idx] += (targetY - scaleYValues.current[idx]) * 0.18;
        scaleXValues.current[idx] += (targetX - scaleXValues.current[idx]) * 0.18;

        const sy = scaleYValues.current[idx];
        const sx = scaleXValues.current[idx];

        el.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

        // Blend ink smoothly from deep charcoal #141210 to warm studio orange #EA580C on squish
        const press = Math.max(0, Math.min(1, (1 - sy) / 0.56));
        const r = Math.round(20 + (234 - 20) * press);
        const g = Math.round(18 + (88 - 18) * press);
        const b = Math.round(16 + (12 - 16) * press);
        el.style.color = `rgb(${r}, ${g}, ${b})`;
      });

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleHeadlinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerXRef.current = e.clientX;
  };

  const handleHeadlinePointerLeave = () => {
    pointerXRef.current = null;
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!firstName.trim() || !email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141210] font-sans">
      <Navbar />

      <main className="flex-1 pt-24 sm:pt-28 pb-12 sm:pb-16 px-6 sm:px-10 lg:px-14 bg-gradient-to-b from-[#FFFDF9] via-white to-white">
        <div className="max-w-7xl mx-auto">
          {/* ============================================================
              HERO INTERACTIVE KINETIC WORDMARK: "Contact Us"
              Cursor hover compresses letters vertically on the baseline
             ============================================================ */}
          <div
            ref={headlineWrapRef}
            onPointerMove={handleHeadlinePointerMove}
            onPointerLeave={handleHeadlinePointerLeave}
            aria-label="Contact Us"
            className="w-full pt-4 pb-8 sm:pb-12 border-b border-orange-200/70 select-none cursor-default overflow-visible"
          >
            <h1 className="flex items-end flex-nowrap whitespace-nowrap font-extrabold tracking-[-0.045em] leading-[0.86] text-[15vw] sm:text-[13.5vw] lg:text-[9.6rem] xl:text-[11.2rem] text-[#141210]">
              {HEADLINE_TEXT.split("").map((char, idx) =>
                char === " " ? (
                  <span
                    key={`space-${idx}`}
                    aria-hidden="true"
                    className="inline-block w-[0.26em] shrink-0"
                  />
                ) : (
                  <span
                    key={`char-${idx}`}
                    ref={(el) => {
                      letterRefs.current[idx] = el;
                    }}
                    style={{ transformOrigin: "bottom center" }}
                    className="inline-block will-change-transform origin-bottom transition-none"
                  >
                    {char}
                  </span>
                )
              )}
            </h1>
          </div>

          {/* ============================================================
              MAIN 2-COLUMN EDITORIAL CONTACT GRID (Image 1 Layout)
             ============================================================ */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 py-12 sm:py-16">
            {/* Left Sidebar: Editorial Title & Studio Information */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-10">
              <div className="space-y-6 max-w-md">
                <div>
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#EA580C] mb-3">
                    Studio Brief · Pentalcloud Consulting
                  </span>
                  <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.12] text-[#141210]">
                    Let&apos;s build your next{" "}
                    <span className="italic font-bold text-[#EA580C]">
                      social era.
                    </span>
                  </h2>
                </div>

                <p className="text-sm text-stone-600 leading-relaxed">
                  Share your campaign goals, content cadence, or platform workflow
                  needs. Our creative directors and engineering team review every
                  inquiry directly to scope production and channel sync cleanly.
                </p>

                <ul className="space-y-3 pt-2 text-xs sm:text-sm text-stone-700">
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-2 shrink-0" />
                    <span>Unified social publishing, cinema reels, and creator campaigns</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-2 shrink-0" />
                    <span>Zero Retention BYOS architecture keeping your data in your cloud</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-2 shrink-0" />
                    <span>Direct producer and team response within one business day</span>
                  </li>
                </ul>
              </div>

              <div className="hidden lg:flex flex-wrap items-center gap-4 text-xs text-stone-500 pt-6">
                <Link
                  href="/privacy"
                  className="hover:text-[#EA580C] transition-colors"
                >
                  Privacy Policy
                </Link>
                <span aria-hidden="true" className="text-orange-200">
                  ·
                </span>
                <Link
                  href="/terms"
                  className="hover:text-[#EA580C] transition-colors"
                >
                  Terms of Service
                </Link>
                <span aria-hidden="true" className="text-orange-200">
                  ·
                </span>
                <Link
                  href="/data-deletion"
                  className="hover:text-[#EA580C] transition-colors"
                >
                  Data Deletion
                </Link>
              </div>
            </div>

            {/* Right Column: Clean Minimalist Underline Project Brief Form */}
            <div className="lg:col-span-7">
              {submitted ? (
                <div className="rounded-[24px] bg-[#FFF9F4] border border-orange-200/85 p-8 sm:p-10 shadow-[0_20px_50px_-24px_rgba(234,88,12,0.18)]">
                  <div className="w-11 h-11 rounded-full bg-[#EA580C] text-white flex items-center justify-center mb-5 shadow-[0_8px_20px_rgba(234,88,12,0.3)]">
                    <Check className="w-5 h-5" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#141210] mb-2">
                    Brief received,{" "}
                    <span className="italic font-bold text-[#EA580C]">
                      {firstName}.
                    </span>
                  </h2>
                  <p className="text-sm text-stone-600 leading-relaxed max-w-md mb-6">
                    Your inquiry for <strong className="text-[#141210]">{service}</strong> has been prepared for our regional producers. We respond to all studio briefs within one business day.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setFirstName("");
                      setLastName("");
                      setEmail("");
                      setDescription("");
                      setSubscribe(false);
                    }}
                    className="inline-flex items-center px-5 py-2.5 rounded-full bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold uppercase tracking-[0.12em] text-[#141210] hover:text-[#EA580C] transition-colors cursor-pointer"
                  >
                    Send Another Brief
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-8">
                  {/* Name (required) */}
                  <div>
                    <label className="block text-sm font-medium text-[#141210] mb-3">
                      Name <span className="text-stone-400 font-normal">(required)</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8">
                      <div>
                        <label
                          htmlFor="contact-first-name"
                          className="block text-xs text-stone-500 mb-1.5"
                        >
                          First Name
                        </label>
                        <input
                          id="contact-first-name"
                          type="text"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Aarav"
                          className="w-full bg-transparent border-b border-stone-300 focus:border-[#EA580C] py-2 text-sm text-[#141210] placeholder:text-stone-300 outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="contact-last-name"
                          className="block text-xs text-stone-500 mb-1.5"
                        >
                          Last Name
                        </label>
                        <input
                          id="contact-last-name"
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Mehta"
                          className="w-full bg-transparent border-b border-stone-300 focus:border-[#EA580C] py-2 text-sm text-[#141210] placeholder:text-stone-300 outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Custom Interactive Service Dropdown */}
                  <div ref={serviceDropdownRef} className="relative">
                    <label
                      id="contact-service-label"
                      className="block text-sm font-medium text-[#141210] mb-1.5"
                    >
                      Service
                    </label>

                    <button
                      type="button"
                      aria-labelledby="contact-service-label"
                      aria-haspopup="listbox"
                      aria-expanded={serviceOpen}
                      onClick={() => setServiceOpen((prev) => !prev)}
                      className={`w-full flex items-center justify-between bg-transparent border-b py-2.5 pr-1 text-left text-sm outline-none transition-colors cursor-pointer ${
                        serviceOpen
                          ? "border-[#EA580C] text-[#141210]"
                          : "border-stone-300 hover:border-stone-400 text-[#141210]"
                      }`}
                    >
                      <span className="font-medium text-[#141210]">
                        {service}
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200 ${
                          serviceOpen
                            ? "bg-orange-50 text-[#EA580C] rotate-180"
                            : "text-stone-400"
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </span>
                    </button>

                    <AnimatePresence>
                      {serviceOpen && (
                        <motion.ul
                          role="listbox"
                          aria-labelledby="contact-service-label"
                          initial={{ opacity: 0, y: -6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className="absolute left-0 right-0 mt-2 z-30 rounded-2xl bg-white border border-orange-200/85 shadow-[0_24px_56px_-18px_rgba(234,88,12,0.22),0_8px_20px_-8px_rgba(20,18,16,0.06)] p-2 space-y-0.5"
                        >
                          {SERVICES_LIST.map((item) => {
                            const isSelected = service === item.label;
                            return (
                              <li key={item.label} role="presentation">
                                <button
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    setService(item.label);
                                    setServiceOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all duration-150 cursor-pointer ${
                                    isSelected
                                      ? "bg-[#FFF9F4] text-[#EA580C]"
                                      : "text-[#141210] hover:bg-[#FFF9F4]/80"
                                  }`}
                                >
                                  <div>
                                    <span
                                      className={`block text-sm font-medium ${
                                        isSelected
                                          ? "text-[#EA580C]"
                                          : "text-[#141210]"
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                    <span className="block text-[11px] text-stone-500 mt-0.5">
                                      {item.tagline}
                                    </span>
                                  </div>

                                  {isSelected ? (
                                    <span className="w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-[0_4px_10px_rgba(234,88,12,0.3)]">
                                      <Check className="w-3 h-3" />
                                    </span>
                                  ) : (
                                    <span className="w-2 h-2 rounded-full bg-orange-200/70 shrink-0 mr-1.5" />
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Email (required) + Updates toggle */}
                  <div className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-sm font-medium text-[#141210] mb-1.5"
                      >
                        Email <span className="text-stone-400 font-normal">(required)</span>
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full bg-transparent border-b border-stone-300 focus:border-[#EA580C] py-2 text-sm text-[#141210] placeholder:text-stone-300 outline-none transition-colors"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none group">
                      <input
                        type="checkbox"
                        checked={subscribe}
                        onChange={(e) => setSubscribe(e.target.checked)}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                          subscribe
                            ? "bg-[#EA580C] border-[#EA580C]"
                            : "bg-white border-stone-400 group-hover:border-[#EA580C]"
                        }`}
                      >
                        {subscribe && <Check className="w-2.5 h-2.5 text-white" />}
                      </span>
                      <span className="text-xs text-stone-600 group-hover:text-[#141210] transition-colors">
                        Sign up for news and updates
                      </span>
                    </label>
                  </div>

                  {/* Project description */}
                  <div>
                    <label
                      htmlFor="contact-description"
                      className="block text-sm font-medium text-[#141210] mb-1.5"
                    >
                      Project description
                    </label>
                    <textarea
                      id="contact-description"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Share your campaign goals, target social feeds, and launch timeline..."
                      className="w-full resize-none bg-transparent border-b border-stone-300 focus:border-[#EA580C] py-2 text-sm text-[#141210] placeholder:text-stone-300 outline-none transition-colors"
                    />
                  </div>

                  {/* Submit Button */}
                  <div className="pt-2">
                    <ShimmerButton type="submit">Submit</ShimmerButton>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* ============================================================
              BOTTOM EDITORIAL CONTACT STRIP (Image 1 Lower Lockup)
             ============================================================ */}
          <div className="pt-10 sm:pt-14 pb-4 border-t border-orange-200/70">
            <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-4 pb-8">
              <a
                href="mailto:privacy@adstudiox.com"
                className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.03em] text-[#141210] hover:text-[#EA580C] transition-colors"
              >
                privacy@adstudiox.com
              </a>

              <Link
                href="/#connect"
                className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.03em] text-[#EA580C] hover:text-[#141210] transition-colors"
              >
                @adstudiox
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-orange-100 text-xs text-stone-500">
              <div>
                <p className="text-[#141210] font-medium">
                  Bangalore · Dubai · Doha
                </p>
                <p>Pentalcloud Consulting · 2026</p>
              </div>

              <div className="sm:text-center">
                <p className="text-[#141210] font-medium">Office hours</p>
                <p>Monday to Friday 10 AM to 7 PM GST</p>
              </div>

              <div className="sm:text-right flex sm:justify-end items-center gap-2">
                <span>Say hello</span>
                <a
                  href="#contact-first-name"
                  className="font-semibold text-[#141210] underline underline-offset-4 decoration-orange-300 hover:text-[#EA580C] hover:decoration-[#EA580C] transition-colors"
                >
                  Work with us
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>

      <FooterSection />
    </div>
  );
}
