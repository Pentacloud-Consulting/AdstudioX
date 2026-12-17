"use client";

import React, { useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink, Info } from "lucide-react";

interface RedirectUriItem {
  uri: string;
  label: string;
}

const REDIRECT_URIS: RedirectUriItem[] = [
  {
    uri: "https://adstudiox.com/api/storage/google-drive/callback",
    label: "Production",
  },
  {
    uri: "https://www.adstudiox.com/api/storage/google-drive/callback",
    label: "If www is used",
  },
  {
    uri: "http://localhost:3000/api/storage/google-drive/callback",
    label: "Local testing",
  },
];

export function OAuthSetupGuide(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [copiedUri, setCopiedUri] = useState<string | null>(null);

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUri(value);
      window.setTimeout(() => {
        setCopiedUri((prev) => (prev === value ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <section className="py-5">
      <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7]">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#EA580C]">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-[#141210]">
                Google Cloud OAuth Setup &amp; Redirect URIs
              </h3>
              <p className="text-[11px] text-neutral-500">
                {open
                  ? "Click to hide setup steps"
                  : "Click to view Authorized Redirect URIs & fix Error 400: redirect_uri_mismatch"}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#EA580C] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {open && (
          <div className="space-y-4 border-t border-orange-100 px-4 py-4 text-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#141210]">
                  Step 1 · Add Authorized Redirect URIs in Google Cloud Console
                </p>
                <p className="text-[11px] leading-relaxed text-neutral-600">
                  Open{" "}
                  <span className="font-semibold text-[#141210]">
                    Google Cloud Console → APIs &amp; Services → Credentials → OAuth 2.0 Client ID → Authorized redirect URIs
                  </span>
                  , add these exact URIs, and click <span className="font-semibold">Save</span>:
                </p>
              </div>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-2 text-[11px] font-semibold text-white shadow-sm hover:opacity-95"
              >
                <span>Open Google Cloud Console</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="space-y-2">
              {REDIRECT_URIS.map((item) => {
                const isCopied = copiedUri === item.uri;
                return (
                  <div
                    key={item.uri}
                    className="flex flex-col gap-2 rounded-xl border border-orange-200/70 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="inline-block rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C]">
                        {item.label}
                      </span>
                      <p className="break-all font-mono text-[11px] text-[#141210]">
                        {item.uri}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.uri)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-orange-200 bg-[#FFF9F4] px-3 py-1.5 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-100/70 cursor-pointer sm:self-center"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-orange-200/70 bg-white px-3.5 py-3 space-y-1">
              <p className="font-semibold text-[#141210]">
                Step 2 · Test Users (if OAuth Consent Screen is in Testing mode)
              </p>
              <p className="text-[11px] leading-relaxed text-neutral-600">
                If your app is not published yet, go to{" "}
                <span className="font-semibold text-[#141210]">
                  OAuth consent screen → Test users
                </span>{" "}
                and add each teammate&apos;s Gmail address so Google allows them to connect their Drive.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

