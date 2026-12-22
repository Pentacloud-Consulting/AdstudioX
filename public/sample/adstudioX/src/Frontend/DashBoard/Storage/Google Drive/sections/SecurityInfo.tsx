"use client";

import React from "react";

export function SecurityInfo(): React.ReactElement {
  const pillars = [
    {
      title: "AES-256-GCM Token Vault",
      desc: "OAuth refresh tokens are encrypted at rest with per-record random IVs and authenticated tags before entering storage.",
    },
    {
      title: "PKCE (S256) + Signed State",
      desc: "Every OAuth authorization round-trip binds a cryptographic code_verifier and HMAC-signed org state to block CSRF.",
    },
    {
      title: "Zero-Retention Export",
      desc: "adstudioX streams campaign artifacts directly into your Drive and never mirrors your Drive contents in our database.",
    },
  ];

  return (
    <section className="py-7">
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#EA580C]" aria-hidden="true" />
        <h2 className="text-base font-bold text-[#141210]">
          Security & Zero-Retention Architecture
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {pillars.map((pillar) => (
          <div
            key={pillar.title}
            className="rounded-2xl border border-orange-200/70 bg-white p-4"
          >
            <p className="text-xs font-bold text-[#141210]">{pillar.title}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
              {pillar.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
