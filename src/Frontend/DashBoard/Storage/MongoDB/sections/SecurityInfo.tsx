"use client";

import React from "react";

export default function SecurityInfo(): React.ReactElement {
  const items = [
    {
      title: "Zero-Retention Storage",
      desc: "Drafts, sentiment scores, and reports stream directly to your cluster and are never stored on adstudioX servers.",
    },
    {
      title: "AES-256-GCM Credential Vault",
      desc: "Connection URIs are encrypted with a unique random IV and authenticated tag before persistence.",
    },
    {
      title: "Least-Privilege DB User",
      desc: "Use a dedicated MongoDB user scoped solely to readWrite on your target database.",
    },
    {
      title: "SSRF Guard & IP Allowlist",
      desc: "Localhost and private network IPs are blocked. Add adstudioX outbound egress IPs to your Atlas Network Access list.",
    },
  ];

  return (
    <section
      aria-label="Security architecture"
      className="py-7"
    >
      <h2 className="text-sm font-semibold text-stone-900">
        Security & Data Handling
      </h2>
      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.title} className="border-l-2 border-stone-200 pl-3.5">
            <p className="text-xs font-semibold text-stone-900">{item.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-stone-500">
              {item.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
