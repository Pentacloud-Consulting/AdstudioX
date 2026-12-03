import React from "react";
import Link from "next/link";
import { ArrowUpRight, Mail, ShieldCheck } from "lucide-react";
import Navbar from "@/Frontend/Components/Navbar";
import FooterSection from "@/Frontend/Home/Sections/FooterSection";

export interface LegalBulletItem {
  label?: string;
  text: string;
}

export interface LegalSubGroup {
  title: string;
  items: string[];
}

export interface LegalSectionItem {
  num: string;
  heading: string;
  paragraphs?: string[];
  bullets?: LegalBulletItem[];
  subGroups?: LegalSubGroup[];
  callout?: {
    text: string;
    tone?: "warm" | "emphasis";
  };
  contactCard?: {
    company: string;
    website: string;
    email: string;
  };
}

interface LegalPageLayoutProps {
  eyebrow: string;
  titlePrefix: string;
  titleHighlight: string;
  effectiveDate: string;
  lastUpdated: string;
  subBadge?: string;
  introCallout?: {
    label?: string;
    text: string;
  };
  introParagraph?: string;
  activePath?: "/privacy" | "/terms" | "/data-deletion";
  sections: LegalSectionItem[];
  copyrightNotice: string;
}

export default function LegalPageLayout({
  eyebrow,
  titlePrefix,
  titleHighlight,
  effectiveDate,
  lastUpdated,
  subBadge,
  introCallout,
  introParagraph,
  sections,
  copyrightNotice,
}: LegalPageLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141210] font-sans">
      <Navbar />

      <main className="flex-1 pt-24 sm:pt-28 pb-16 sm:pb-20 px-4 sm:px-8 bg-gradient-to-b from-[#FFFBF7] via-white to-white">
        <div className="max-w-4xl mx-auto">
          {/* Editorial Legal Hero Card */}
          <div className="rounded-[28px] bg-[#FFF9F4] border border-orange-200/80 p-7 sm:p-10 mb-8 shadow-[0_18px_48px_-24px_rgba(234,88,12,0.12)]">
            <div className="flex flex-wrap items-center gap-2.5 mb-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-orange-200/80 text-xs font-medium text-[#EA580C]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{eyebrow}</span>
              </div>
              {subBadge && (
                <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-orange-100/70 border border-orange-200/70 text-xs font-medium text-[#141210]">
                  {subBadge}
                </div>
              )}
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#141210] leading-[1.1] mb-4">
              {titlePrefix}{" "}
              <span className="italic font-bold text-[#EA580C]">
                {titleHighlight}
              </span>
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-stone-500">
              <span>
                Effective Date:{" "}
                <span className="text-[#141210]">{effectiveDate}</span>
              </span>
              <span aria-hidden="true" className="text-orange-300">
                |
              </span>
              <span>
                Last Updated:{" "}
                <span className="text-[#141210]">{lastUpdated}</span>
              </span>
            </div>

            {introCallout && (
              <div className="mt-6 rounded-2xl bg-white border border-orange-200/80 p-4 sm:p-5 text-sm text-stone-700 leading-relaxed">
                {introCallout.label && (
                  <span className="font-semibold text-[#EA580C]">
                    {introCallout.label}{" "}
                  </span>
                )}
                <span>{introCallout.text}</span>
              </div>
            )}

            {introParagraph && (
              <p className="mt-4 text-sm sm:text-[15px] text-stone-600 leading-relaxed">
                {introParagraph}
              </p>
            )}
          </div>

          {/* Structured Legal Clauses */}
          <div className="space-y-5">
            {sections.map((section) => (
              <section
                key={section.num}
                className="rounded-2xl bg-white border border-orange-100 p-6 sm:p-8 shadow-[0_6px_24px_-16px_rgba(20,18,16,0.08)]"
              >
                <div className="flex items-baseline gap-3 mb-3.5">
                  {!/^\d+\./.test(section.heading) && (
                    <span className="text-xs font-mono font-semibold tracking-[0.18em] text-[#EA580C] shrink-0">
                      {section.num}
                    </span>
                  )}
                  <h2 className="text-lg sm:text-2xl font-semibold tracking-[-0.02em] text-[#141210]">
                    {section.heading}
                  </h2>
                </div>

                <div className="space-y-3.5 text-sm sm:text-[15px] text-stone-600 leading-relaxed">
                  {section.paragraphs?.map((text, idx) => (
                    <p key={idx}>{text}</p>
                  ))}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="space-y-2.5 pt-1">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx} className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-2 shrink-0" />
                          <span>
                            {bullet.label && (
                              <strong className="font-semibold text-[#141210]">
                                {bullet.label}{" "}
                              </strong>
                            )}
                            {bullet.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.subGroups && section.subGroups.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      {section.subGroups.map((group) => (
                        <div
                          key={group.title}
                          className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 sm:p-5"
                        >
                          <h3 className="text-sm font-semibold text-[#141210] mb-2.5">
                            {group.title}
                          </h3>
                          <ul className="space-y-2 text-xs sm:text-sm text-stone-600">
                            {group.items.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-1.5 shrink-0" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {section.callout && (
                    <div
                      className={`rounded-xl p-4 sm:p-5 text-xs sm:text-sm leading-relaxed border ${
                        section.callout.tone === "emphasis"
                          ? "bg-[#FFF9F4] border-orange-200/90 text-[#141210]/90 font-medium"
                          : "bg-orange-50/60 border-orange-200/70 text-stone-700"
                      }`}
                    >
                      {section.callout.text}
                    </div>
                  )}

                  {section.contactCard && (
                    <div className="mt-2 rounded-xl bg-[#FFF9F4] border border-orange-200/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1 text-sm">
                        <div className="font-semibold text-[#141210]">
                          {section.contactCard.company}
                        </div>
                        <div className="text-xs sm:text-sm text-stone-600">
                          Website:{" "}
                          <a
                            href={section.contactCard.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#EA580C] hover:underline font-medium"
                          >
                            {section.contactCard.website}
                          </a>
                        </div>
                      </div>

                      <a
                        href={`mailto:${section.contactCard.email}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-orange-200 hover:border-[#EA580C] text-xs sm:text-sm font-medium text-[#141210] hover:text-[#EA580C] transition-colors w-fit shrink-0"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>{section.contactCard.email}</span>
                      </a>
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* Legal Document Endcard & Bottom Navigation */}
          <div className="mt-10 rounded-2xl bg-[#FFF9F4] border border-orange-200/80 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs sm:text-sm font-medium text-stone-600">
              {copyrightNotice}
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#EA580C] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#C2410C] transition-colors shrink-0 w-fit"
            >
              <span>Contact Studio</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </main>

      <FooterSection />
    </div>
  );
}
