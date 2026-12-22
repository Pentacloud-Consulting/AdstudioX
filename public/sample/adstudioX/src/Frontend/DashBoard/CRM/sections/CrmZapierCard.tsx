"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
  Zap,
} from "lucide-react";

const LIVE_ORIGIN = "https://adstudiox.com";
const LOCAL_ORIGIN = "http://localhost:3000";

interface ZapierKeyStatus {
  configured: boolean;
  last4: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
}

const EXAMPLE_BODY = `{
  "email": "{{contact email}}",
  "destination": "linkedin",
  "adAccountId": "561751222",
  "audienceName": "HubSpot New Leads"
}`;

function formatTime(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function CopyBtn({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: string | null;
  onCopy: (label: string, text: string) => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={() => onCopy(label, value)}
      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-[#FFF9F4] px-2.5 py-1.5 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer shrink-0"
    >
      {copied === label ? (
        <>
          <Check className="w-3.5 h-3.5" /> Copied
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" /> Copy
        </>
      )}
    </button>
  );
}

export default function CrmZapierCard(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ZapierKeyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/zapier/key", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: ZapierKeyStatus;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.status) {
        setError(data.error || "Failed to load Zapier key status.");
        return;
      }
      setError(null);
      setStatus(data.status);
    } catch {
      setError("Network error loading Zapier key status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/zapier/key", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: { ok?: boolean; status?: ZapierKeyStatus; error?: string };
        }) => {
          if (!active) return;
          if (!ok || !data.ok || !data.status) {
            setError(data.error || "Failed to load Zapier key status.");
            return;
          }
          setStatus(data.status);
        }
      )
      .catch(() => {
        if (active) setError("Network error loading Zapier key status.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(
        () => setCopied((prev) => (prev === label ? null : prev)),
        1800
      );
    } catch {
      // Clipboard unavailable.
    }
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/crm/zapier/key", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        key?: string;
        status?: ZapierKeyStatus;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.key) {
        setError(data.error || "Could not generate the key.");
        return;
      }
      setFreshKey(data.key);
      setStatus(data.status ?? null);
    } catch {
      setError("Network error generating the key.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/crm/zapier/key", { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not revoke the key.");
        return;
      }
      setFreshKey(null);
      await loadStatus();
    } catch {
      setError("Network error revoking the key.");
    } finally {
      setBusy(false);
    }
  };

  const isLocal = process.env.NODE_ENV !== "production";
  const liveWebhookUrl = `${LIVE_ORIGIN}/api/crm/zapier/ingest`;
  const localWebhookUrl = `${LOCAL_ORIGIN}/api/crm/zapier/ingest`;
  const onCopy = (label: string, text: string) => void copy(label, text);

  return (
    <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-orange-50/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-orange-100 text-[#EA580C] shrink-0">
            <Zap className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#141210]">
              Zapier Connection (HubSpot, Zoho &amp; 6,000+ apps)
            </p>
            <p className="text-[11px] text-stone-500">
              Send contacts from any Zap straight to Meta or LinkedIn
              audiences, zero retention
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#EA580C] shrink-0">
          {status?.configured ? "Key active" : "Set up"}
          {open ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </span>
      </button>

      {open && (
        <div className="border-t border-orange-200/70 px-5 py-5 space-y-4 bg-white/70 text-xs">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
              {error}
            </div>
          )}

          <ol className="list-decimal list-inside space-y-1.5 text-stone-600 leading-relaxed">
            <li>
              Click <strong>Generate key</strong> below and copy it (shown only
              once).
            </li>
            <li>
              In Zapier create a Zap: trigger <strong>HubSpot</strong> (or Zoho,
              Sheets, Typeform...) → action <strong>Webhooks by Zapier → POST</strong>.
            </li>
            <li>
              Set URL to the webhook URL below, Payload Type <strong>JSON</strong>,
              and add header <code>x-adstudiox-key</code> with your key.
            </li>
            <li>
              Map the contact&apos;s email into <code>email</code>. Repeated runs
              append to the same audience automatically.
            </li>
          </ol>

          <div className="space-y-2">
            {isLocal && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-orange-200/70 bg-white px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                    Webhook URL (Local, POST)
                  </p>
                  <code className="block text-[11px] text-[#141210] break-all font-mono">
                    {localWebhookUrl}
                  </code>
                </div>
                <CopyBtn
                  label="url-local"
                  value={localWebhookUrl}
                  copied={copied}
                  onCopy={onCopy}
                />
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-orange-200/70 bg-white px-3 py-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                  Webhook URL (Live, POST)
                </p>
                <code className="block text-[11px] text-[#141210] break-all font-mono">
                  {liveWebhookUrl}
                </code>
              </div>
              <CopyBtn
                label="url-live"
                value={liveWebhookUrl}
                copied={copied}
                onCopy={onCopy}
              />
            </div>
            {isLocal && (
              <p className="text-[11px] text-stone-500">
                Zapier cannot reach <code>localhost</code>; use the Live URL in your
                Zap. The Local URL is only for testing from this machine (curl or
                Postman).
              </p>
            )}
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
              Loading key status...
            </div>
          ) : (
            <div className="rounded-xl border border-orange-200/70 bg-white px-3 py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#EA580C]" />
                  <span className="font-semibold text-[#141210]">
                    {status?.configured
                      ? `Key ending ...${status.last4}`
                      : "No key yet"}
                  </span>
                  {status?.configured && (
                    <span className="text-[11px] text-stone-500">
                      Created {formatTime(status.createdAt)} · Last used{" "}
                      {formatTime(status.lastUsedAt)}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void generate()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {status?.configured ? "Rotate key" : "Generate key"}
                  </button>
                  {status?.configured && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void revoke()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-600 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      Revoke
                    </button>
                  )}
                </div>
              </div>

              {freshKey && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 space-y-1.5">
                  <p className="text-[11px] font-semibold text-amber-900">
                    Copy this key now. It will not be shown again.
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[11px] break-all font-mono text-[#141210]">
                      {freshKey}
                    </code>
                    <CopyBtn label="key" value={freshKey} copied={copied} onCopy={onCopy} />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-orange-200/70 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#141210]">
                Example JSON body
              </p>
              <CopyBtn label="body" value={EXAMPLE_BODY} copied={copied} onCopy={onCopy} />
            </div>
            <pre className="text-[11px] font-mono text-[#141210] overflow-x-auto leading-relaxed">
              {EXAMPLE_BODY}
            </pre>
            <p className="text-[11px] text-stone-500">
              Optional: <code>emails</code> (up to 1000, list or comma
              separated) or <code>audienceId</code> to append to an existing
              audience. Use <code>&quot;destination&quot;: &quot;meta&quot;</code> with an
              <code> act_...</code> ad account for Facebook/Instagram.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

