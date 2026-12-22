"use client";

import React from "react";
import { KeyRound, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";

const SECURITY_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Zero-Retention S3 Writes",
    description:
      "Drafts, sentiment scores, and campaign reports stream straight into your S3 bucket via PutObject without intermediate persistence.",
  },
  {
    icon: LockKeyhole,
    title: "AES-256-GCM Credential Vault",
    description:
      "Bucket names, Role ARNs, and IAM keys are encrypted with unique random IVs and authenticated encryption tags before saving.",
  },
  {
    icon: KeyRound,
    title: "Confused-Deputy Protection",
    description:
      "STS AssumeRole uses an immutable, server-generated ExternalId per workspace that can never be forged by client payloads.",
  },
  {
    icon: ShieldAlert,
    title: "Prefix & SSE Enforcement",
    description:
      "All objects are encrypted at rest in S3 using SSE-S3 (AES256) or your AWS KMS CMK and scoped strictly to your configured prefix.",
  },
];

export default function SecurityInfo() {
  return (
    <section
      aria-label="AWS BYOS security architecture"
      className="py-7"
    >
      <div className="pb-4 border-b border-orange-100">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Security Architecture</span>
        </span>
        <h2 className="text-base font-semibold text-[#141210] mt-1">
          How Your Amazon S3 Credentials &amp; Files Stay Protected
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-5">
        {SECURITY_PILLARS.map((item) => {
          const IconComp = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2"
            >
              <div className="w-8 h-8 rounded-lg bg-[#FFF9F4] border border-orange-200 text-[#EA580C] flex items-center justify-center">
                <IconComp className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-semibold text-[#141210]">
                {item.title}
              </h3>
              <p className="text-[11px] text-stone-500 leading-relaxed">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
