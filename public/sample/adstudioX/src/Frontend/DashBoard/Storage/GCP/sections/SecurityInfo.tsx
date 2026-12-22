"use client";

import React from "react";
import { KeyRound, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";

const SECURITY_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Zero-Retention GCS Writes",
    description:
      "Drafts, sentiment scores, and reports write directly into your Google Cloud Storage bucket with zero intermediate storage on adstudioX.",
  },
  {
    icon: LockKeyhole,
    title: "AES-256-GCM Credential Vault",
    description:
      "Grant Access mode stores zero private keys; legacy JSON keys are encrypted at rest with unique random IVs and authenticated tags.",
  },
  {
    icon: KeyRound,
    title: "Ownership Label Guard",
    description:
      "Every workspace receives a server-pinned adstudiox-verify label token preventing unauthorized bucket binding (confused-deputy protection).",
  },
  {
    icon: ShieldAlert,
    title: "Prefix & CMEK Isolation",
    description:
      "IAM conditions restrict writes to your configured folder prefix and support Customer-Managed Encryption Keys (Cloud KMS).",
  },
];

export default function SecurityInfo() {
  return (
    <section
      aria-label="GCP BYOS security architecture"
      className="py-7"
    >
      <div className="pb-4 border-b border-orange-100">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Security Architecture</span>
        </span>
        <h2 className="text-base font-semibold text-[#141210] mt-1">
          How Your Google Cloud Storage Bucket &amp; Keys Stay Protected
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
