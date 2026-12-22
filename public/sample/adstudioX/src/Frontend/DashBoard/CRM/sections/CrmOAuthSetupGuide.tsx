"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Info,
} from "lucide-react";

const LOCAL_CALLBACK = "http://localhost:3000/api/crm/callback";
const LIVE_CALLBACK = "https://adstudiox.com/api/crm/callback";
const HUBSPOT_SCOPES =
  "crm.objects.contacts.read crm.lists.read crm.objects.owners.read crm.objects.leads.read";
const ENV_TEMPLATE = `# Optional Server Defaults (users can also enter keys directly in UI per workspace)
HUBSPOT_CLIENT_ID=your_hubspot_client_id
HUBSPOT_CLIENT_SECRET=your_hubspot_client_secret

# Zoho
ZOHO_CLIENT_ID=your_zoho_client_id
ZOHO_CLIENT_SECRET=your_zoho_client_secret
ZOHO_REGION=in`;

function CopyRow({
  label,
  value,
  copiedKey,
  onCopy,
}: {
  label: string;
  value: string;
  copiedKey: string | null;
  onCopy: (key: string, text: string) => void;
}): React.ReactElement {
  const isCopied = copiedKey === label;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-orange-200/70 bg-white px-3 py-2">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
          {label}
        </p>
        <code className="block text-[11px] text-[#141210] break-all font-mono">
          {value}
        </code>
      </div>
      <button
        type="button"
        onClick={() => onCopy(label, value)}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-orange-200 bg-[#FFF9F4] px-2.5 py-1.5 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer shrink-0"
      >
        {isCopied ? (
          <>
            <Check className="w-3.5 h-3.5" />
            Copied
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            Copy
          </>
        )}
      </button>
    </div>
  );
}

export default function CrmOAuthSetupGuide(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const isLocal = process.env.NODE_ENV !== "production";

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable; ignore gracefully.
    }
  };

  return (
    <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-orange-50/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-orange-100 text-[#EA580C] shrink-0">
            <Info className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#141210]">
              CRM OAuth Setup Guide (HubSpot &amp; Zoho)
            </p>
            <p className="text-[11px] text-stone-500">
              One-time setup steps, Redirect URIs, and required scopes to copy
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#EA580C] shrink-0">
          {open ? "Close" : "Open"}
          {open ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {open && (
        <div className="border-t border-orange-200/70 px-5 py-5 space-y-5 bg-white/70">
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 leading-relaxed">
            <strong>Dynamic Per-Workspace Setup:</strong> Enter any HubSpot or Zoho App{" "}
            <strong>Client ID</strong> &amp; <strong>Client Secret</strong> directly on the connector cards below (or set shared defaults in server <code>.env</code>). Disconnecting clears that provider&apos;s tokens, saved app keys, and imported report leads cleanly so you can connect any other CRM account without leftover state.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* HubSpot */}
            <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#141210]">
                  A. HubSpot CRM Setup
                </h4>
                <a
                  href="https://developers.hubspot.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50"
                >
                  Open HubSpot
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-stone-600 leading-relaxed">
                <li>
                  Open HubSpot Developer Portal → <strong>Apps</strong> →{" "}
                  <strong>Create app</strong>.
                </li>
                <li>
                  Go to the <strong>Auth</strong> tab and add the Redirect URL
                  {isLocal ? "s" : ""} below.
                </li>
                <li>
                  Add the required read-only scopes below (no write access
                  needed).
                </li>
                <li>
                  Copy <strong>Client ID</strong> and{" "}
                  <strong>Client Secret</strong> into your server env.
                </li>
              </ol>
              <div className="space-y-2">
                {isLocal && (
                  <CopyRow
                    label="HubSpot Redirect URL (Local)"
                    value={LOCAL_CALLBACK}
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                )}
                <CopyRow
                  label="HubSpot Redirect URL (Live)"
                  value={LIVE_CALLBACK}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
                <CopyRow
                  label="HubSpot Scopes"
                  value={HUBSPOT_SCOPES}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
              </div>
            </div>

            {/* Zoho */}
            <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#141210]">
                  B. Zoho CRM Setup
                </h4>
                <a
                  href="https://api-console.zoho.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50"
                >
                  Open Zoho Console
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-stone-600 leading-relaxed">
                <li>
                  Open Zoho API Console (India: <code>.in</code>, Global:{" "}
                  <code>.com</code>).
                </li>
                <li>
                  Click <strong>Add Client</strong> →{" "}
                  <strong>Server-based Applications</strong>.
                </li>
                <li>
                  Add the <strong>Authorized Redirect URI{isLocal ? "s" : ""}</strong>{" "}
                  below.
                </li>
                <li>
                  Copy <strong>Client ID</strong> and{" "}
                  <strong>Client Secret</strong> into your server env.
                </li>
              </ol>
              <div className="space-y-2">
                {isLocal && (
                  <CopyRow
                    label="Zoho Redirect URI (Local)"
                    value={LOCAL_CALLBACK}
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                )}
                <CopyRow
                  label="Zoho Redirect URI (Live)"
                  value={LIVE_CALLBACK}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#141210]">
                {isLocal
                  ? "Server Environment Variables (.env.local / VPS .env)"
                  : "Server Environment Variables (.env)"}
              </p>
              <button
                type="button"
                onClick={() => handleCopy("env", ENV_TEMPLATE)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
              >
                {copiedKey === "env" ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy template
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-xl border border-orange-200/70 bg-white p-3 text-[11px] font-mono text-[#141210] overflow-x-auto leading-relaxed">
              {ENV_TEMPLATE}
            </pre>
            <p className="text-[11px] text-stone-500">
              Add these values on the server and restart the app. Then any user
              can click <strong>Connect HubSpot</strong> or{" "}
              <strong>Connect Zoho</strong> to authorize their own CRM account.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

