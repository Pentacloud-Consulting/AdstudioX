"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";

const SHOWCASE_SLIDES = [
  {
    title: "One Platform to Streamline All Social & Analytics",
    subtitle:
      "Publish across Meta, LinkedIn, TikTok, and Google Ads with unified real-time reporting in one creative command center.",
  },
  {
    title: "Zero-Retention BYOS Cloud Architecture",
    subtitle:
      "Connect your own MongoDB, AWS, GCP, or Google Drive storage so campaign assets and audience records stay under your direct custody.",
  },
  {
    title: "AI Sentiment & CRM-to-Ad Orchestration",
    subtitle:
      "Track live comment sentiment and synchronize hashed CRM audiences smoothly without diluting creative craft.",
  },
];

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Rotate left spotlight highlights smoothly
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, []);

  // Redirect straight to /dashboard if already signed in, otherwise prefill remembered email
  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/session")
      .then((res) => {
        if (mounted && res.ok) {
          router.replace("/dashboard");
          return;
        }
        return fetch("/api/auth/remember")
          .then((rememberRes) => (rememberRes.ok ? rememberRes.json() : null))
          .then((data: { remembered?: boolean; email?: string | null } | null) => {
            if (mounted && data?.remembered && data.email) {
              setEmail(data.email);
              setRememberMe(true);
            }
          });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok || !data.ok) {
        setError(data.error || "Invalid email or password.");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach authentication server. Please try again.");
      setLoading(false);
    }
  };

  const currentSlide = SHOWCASE_SLIDES[activeSlide];

  return (
    <div className="min-h-screen w-full bg-[#FFFDF9] text-[#141210] font-sans p-3 sm:p-5 flex items-stretch">
      <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 rounded-[28px] overflow-hidden bg-white border border-orange-200/80 shadow-[0_24px_70px_-24px_rgba(234,88,12,0.16)]">
        {/* ============================================================
            LEFT PANEL: Dark Warm Obsidian Showcase Stage (Image 1 Style)
           ============================================================ */}
        <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-end p-10 bg-gradient-to-br from-[#141210] via-[#1C140F] to-[#26160B] text-white overflow-hidden select-none">
          {/* Warm Studio Orange Ambient Spotlight Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 w-[380px] h-[380px] rounded-full bg-[#EA580C]/25 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 w-[320px] h-[220px] rounded-full bg-[#FB923C]/18 blur-[95px]"
          />

          {/* Center-Bottom Emblem + Fixed-Height Slide Copy + Carousel Dots */}
          <div className="relative z-10 w-full flex flex-col items-center text-center pb-10 max-w-sm mx-auto">
            {/* Pure Typography Mark (no container box) */}
            <div className="mb-6">
              <span className="text-5xl font-extrabold tracking-tight text-white">
                a<span className="text-[#F97316]">X</span>
              </span>
            </div>

            {/* Locked Fixed Height keeps aX and indicator dots aligned across all slides */}
            <div className="w-full h-[156px] flex flex-col justify-start">
              <h2 className="text-2xl xl:text-[28px] font-semibold tracking-[-0.025em] leading-[1.2] text-white mb-3.5 transition-all duration-300">
                {currentSlide.title}
              </h2>

              <p className="text-xs sm:text-[13px] text-stone-300/85 leading-relaxed">
                {currentSlide.subtitle}
              </p>
            </div>

            {/* 3 Slide Indicator Dots */}
            <div className="flex items-center gap-2 mt-4">
              {SHOWCASE_SLIDES.map((slide, idx) => (
                <button
                  key={slide.title}
                  type="button"
                  aria-label={`Highlight ${idx + 1}`}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeSlide
                      ? "w-6 bg-[#F97316]"
                      : "w-1.5 bg-white/30 hover:bg-white/55"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Subtle Bottom Meta */}
          <div className="relative z-10 text-center text-[11px] text-stone-400">
            AdstudioX.com · Zero-Retention BYOS Platform
          </div>
        </div>

        {/* ============================================================
            RIGHT PANEL: Clean Pure White Login Form (Login Only)
           ============================================================ */}
        <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-white">
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-[#141210]"
            >
              adstudio<span className="font-extrabold text-[#EA580C] ml-0.5">X</span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-[#EA580C] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to website</span>
            </Link>
          </div>

          {/* Centered Form Box */}
          <div className="w-full max-w-[390px] mx-auto my-auto py-12">
            <div className="text-center mb-8">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#141210] mb-2">
                Welcome back to{" "}
                <span className="text-[#EA580C]">adstudioX</span>
              </h1>
              <p className="text-xs sm:text-sm text-stone-500">
                Please enter your credentials to sign in to your workspace
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Email Input */}
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[#141210] mb-1.5"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded-xl bg-white border border-stone-200 focus:border-[#EA580C] focus:ring-4 focus:ring-orange-500/10 pl-10 pr-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#141210] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl bg-white border border-stone-200 focus:border-[#EA580C] focus:ring-4 focus:ring-orange-500/10 pl-10 pr-11 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#EA580C] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me Toggle Button */}
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe((prev) => !prev)}
                  className="inline-flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none"
                >
                  <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all duration-150 ${
                      rememberMe
                        ? "bg-[#EA580C] border-[#EA580C] text-white shadow-[0_2px_8px_rgba(234,88,12,0.35)]"
                        : "bg-white border-stone-300 group-hover:border-[#EA580C]/70"
                    }`}
                  >
                    {rememberMe && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="text-xs font-medium text-stone-700 group-hover:text-[#141210] transition-colors">
                    Remember me
                  </span>
                </button>
                <span className="text-[11px] text-stone-400">
                  Keep signed in for 30 days
                </span>
              </div>

              {/* Orange Gradient Sign In Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#EA580C] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-sm font-semibold py-3 px-5 shadow-[0_12px_28px_-8px_rgba(234,88,12,0.5)] hover:shadow-[0_16px_34px_-8px_rgba(234,88,12,0.6)] transition-all duration-200 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Bottom Legal Links */}
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3 text-[11px] text-stone-400 pt-4 border-t border-orange-100/80">
            <span>© 2026 Pentalcloud Consulting</span>
            <div className="flex items-center gap-4">
              <Link href="/privacy" className="hover:text-[#EA580C] transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-[#EA580C] transition-colors">
                Terms
              </Link>
              <Link href="/data-deletion" className="hover:text-[#EA580C] transition-colors">
                Data Deletion
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
