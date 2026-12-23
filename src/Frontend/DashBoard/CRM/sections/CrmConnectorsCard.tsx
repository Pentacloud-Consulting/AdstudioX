"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Unplug,
} from "lucide-react";
import type { CrmProvider, CrmPublicConnection } from "@/Backend/CRM/crm.types";

interface CrmConnectorsCardProps {
  connections: CrmPublicConnection[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onDisconnect: (provider: CrmProvider) => Promise<void>;
}

const PROVIDER_META: Record<
  CrmProvider,
  {
    label: string;
    badge: string;
    badgeStyle: string;
    subtitle: string;
    docsHint: string;
  }
> = {
  hubspot: {
    label: "HubSpot CRM",
    badge: "HS",
    badgeStyle: "bg-orange-100 text-[#EA580C] border-orange-200",
    subtitle: "Browse Sales Rep owners, Lists & Contacts via OAuth 2.0.",
    docsHint: "HubSpot Developer Portal → Apps → Auth (Client ID & Secret)",
  },
  zoho: {
    label: "Zoho CRM",
    badge: "Z",
    badgeStyle: "bg-amber-100 text-amber-800 border-amber-200",
    subtitle: "Browse Owner reports, Custom Views & Leads across regions.",
    docsHint: "Zoho API Console → Server-based Applications (Client ID & Secret)",
  },
};

export default function CrmConnectorsCard({
  connections,
  loading,
  onRefresh,
  onDisconnect,
}: CrmConnectorsCardProps): React.ReactElement {
  const [zohoRegionByProvider, setZohoRegionByProvider] = useState<string>("in");
  const [openSetup, setOpenSetup] = useState<Record<CrmProvider, boolean>>({
    hubspot: false,
    zoho: false,
  });
  const [confirmDisconnect, setConfirmDisconnect] = useState<CrmProvider | null>(null);
  const [clientIds, setClientIds] = useState<Record<CrmProvider, string>>({
    hubspot: "",
    zoho: "",
  });
  const [clientSecrets, setClientSecrets] = useState<Record<CrmProvider, string>>({
    hubspot: "",
    zoho: "",
  });
  const [showSecrets, setShowSecrets] = useState<Record<CrmProvider, boolean>>({
    hubspot: false,
    zoho: false,
  });
  const [savingSetup, setSavingSetup] = useState<CrmProvider | null>(null);
  const [busyDisconnect, setBusyDisconnect] = useState<CrmProvider | null>(null);
  const [setupMessage, setSetupMessage] = useState<{
    provider: CrmProvider;
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [copiedCallback, setCopiedCallback] = useState<CrmProvider | null>(null);

  const callbackUri =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/crm/callback`
      : "http://localhost:3000/api/crm/callback";

  const handleCopyCallback = async (provider: CrmProvider) => {
    try {
      await navigator.clipboard.writeText(callbackUri);
      setCopiedCallback(provider);
      window.setTimeout(() => {
        setCopiedCallback((prev) => (prev === provider ? null : prev));
      }, 1600);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const handleSaveSetup = async (provider: CrmProvider, e: React.FormEvent) => {
    e.preventDefault();
    setSavingSetup(provider);
    setSetupMessage(null);
    try {
      const res = await fetch("/api/crm/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          clientId: clientIds[provider],
          clientSecret: clientSecrets[provider] || undefined,
          region: provider === "zoho" ? zohoRegionByProvider : undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setSetupMessage({
          provider,
          type: "err",
          text: data.error || "Could not save CRM app credentials.",
        });
        return;
      }
      setClientSecrets((prev) => ({ ...prev, [provider]: "" }));
      setOpenSetup((prev) => ({ ...prev, [provider]: false }));
      setSetupMessage({
        provider,
        type: "ok",
        text: "App credentials saved for this workspace.",
      });
      await onRefresh();
    } catch {
      setSetupMessage({
        provider,
        type: "err",
        text: "Network error while saving CRM credentials.",
      });
    } finally {
      setSavingSetup(null);
    }
  };

  const handleResetSetup = async (provider: CrmProvider) => {
    setSavingSetup(provider);
    setSetupMessage(null);
    try {
      const res = await fetch("/api/crm/setup", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      if (res.ok) {
        setClientIds((prev) => ({ ...prev, [provider]: "" }));
        setClientSecrets((prev) => ({ ...prev, [provider]: "" }));
        setSetupMessage({
          provider,
          type: "ok",
          text: "Saved workspace credentials cleared.",
        });
        await onRefresh();
      }
    } finally {
      setSavingSetup(null);
    }
  };

  const handleConfirmedDisconnect = async (provider: CrmProvider) => {
    setBusyDisconnect(provider);
    try {
      await onDisconnect(provider);
      setConfirmDisconnect(null);
      setClientIds((prev) => ({ ...prev, [provider]: "" }));
      setClientSecrets((prev) => ({ ...prev, [provider]: "" }));
      setSetupMessage({
        provider,
        type: "ok",
        text: "Disconnected and cleared saved state. Ready for any new account.",
      });
    } finally {
      setBusyDisconnect(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        <span>Loading CRM connectors...</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {connections.map((conn) => {
        const meta = PROVIDER_META[conn.provider];
        const isConnected = conn.status === "connected";
        const activeRegion =
          conn.provider === "zoho"
            ? conn.region || zohoRegionByProvider
            : undefined;
        const showSetupForm = !isConnected && openSetup[conn.provider];
        const connectHref =
          conn.provider === "zoho"
            ? `/api/crm/connect?provider=zoho&region=${encodeURIComponent(
                activeRegion || "in"
              )}`
            : "/api/crm/connect?provider=hubspot";

        return (
          <div
            key={conn.provider}
            className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
              isConnected
                ? "border-emerald-200/90 bg-gradient-to-br from-white to-emerald-50/30"
                : "border-orange-200/80 bg-[#FFFBF7]"
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center text-xs font-extrabold shrink-0 ${meta.badgeStyle}`}
                  >
                    {meta.badge}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#141210]">
                      {meta.label}
                    </h3>
                    <p className="text-[11px] text-stone-500">{meta.subtitle}</p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border shrink-0 ${
                    isConnected
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white text-stone-500 border-orange-200"
                  }`}
                >
                  {isConnected && <CheckCircle2 className="w-3 h-3" />}
                  {isConnected ? "Connected" : "Not Connected"}
                </span>
              </div>

              {isConnected ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#141210]">
                      {conn.accountLabel || "Connected Workspace CRM"}
                    </p>
                    <p className="text-[10px] text-stone-500">
                      {conn.configSource === "workspace"
                        ? `Workspace App (${conn.clientIdPreview || "Configured"})`
                        : "Server Default App"}
                      {conn.provider === "zoho" && conn.region
                        ? ` · Region .${conn.region}`
                        : ""}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-700">
                    Active Session
                  </span>
                </div>
              ) : conn.configSource && conn.configSource !== "none" ? (
                <p className="inline-flex items-center gap-1.5 text-[11px] text-stone-500">
                  <KeyRound className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>
                    {conn.configSource === "workspace"
                      ? `Workspace App (${conn.clientIdPreview || "Configured"})`
                      : "Server Default App (.env)"}
                  </span>
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-[11px] text-stone-500">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  <span>OAuth keys not detected yet — click Enter App Keys or set .env.local</span>
                </p>
              )}

              {setupMessage?.provider === conn.provider && (
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] ${
                    setupMessage.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {setupMessage.text}
                </div>
              )}

              {showSetupForm && (
                <form
                  onSubmit={(e) => void handleSaveSetup(conn.provider, e)}
                  className="rounded-xl border border-orange-200/80 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#141210]">
                      Configure {meta.label} OAuth App
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenSetup((prev) => ({
                          ...prev,
                          [conn.provider]: false,
                        }))
                      }
                      className="text-[10px] font-medium text-stone-500 hover:text-stone-700 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  <p className="text-[10px] text-stone-500">{meta.docsHint}</p>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-orange-100 bg-[#FFFBF7] px-2.5 py-1.5">
                    <div className="min-w-0">
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-stone-400">
                        Redirect URI
                      </p>
                      <code className="block text-[10px] font-mono text-[#141210] truncate">
                        {callbackUri}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCallback(conn.provider)}
                      className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-white px-2 py-1 text-[10px] font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer shrink-0"
                    >
                      {copiedCallback === conn.provider ? (
                        <>
                          <Check className="w-3 h-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                        Client ID
                      </label>
                      <input
                        type="text"
                        required
                        value={clientIds[conn.provider]}
                        onChange={(e) =>
                          setClientIds((prev) => ({
                            ...prev,
                            [conn.provider]: e.target.value,
                          }))
                        }
                        placeholder={
                          conn.clientIdPreview
                            ? `Saved: ${conn.clientIdPreview}`
                            : "Enter App Client ID"
                        }
                        className="w-full rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                        Client Secret
                      </label>
                      <div className="relative">
                        <input
                          type={showSecrets[conn.provider] ? "text" : "password"}
                          autoComplete="new-password"
                          value={clientSecrets[conn.provider]}
                          onChange={(e) =>
                            setClientSecrets((prev) => ({
                              ...prev,
                              [conn.provider]: e.target.value,
                            }))
                          }
                          placeholder={
                            conn.configSource === "workspace"
                              ? "Leave blank to keep saved"
                              : "Enter App Client Secret"
                          }
                          className="w-full rounded-lg border border-orange-200 pl-2.5 pr-8 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-300"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowSecrets((prev) => ({
                              ...prev,
                              [conn.provider]: !prev[conn.provider],
                            }))
                          }
                          aria-label={
                            showSecrets[conn.provider]
                              ? "Hide client secret"
                              : "Show client secret"
                          }
                          title={
                            showSecrets[conn.provider]
                              ? "Hide secret"
                              : "Show secret"
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#EA580C] cursor-pointer"
                        >
                          {showSecrets[conn.provider] ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {conn.provider === "zoho" && (
                    <div>
                      <label className="block text-[10px] font-semibold text-stone-600 mb-1">
                        Zoho Data Center
                      </label>
                      <select
                        aria-label="Zoho Setup Region"
                        value={zohoRegionByProvider}
                        onChange={(e) => setZohoRegionByProvider(e.target.value)}
                        className="w-full rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="in">India (.in)</option>
                        <option value="com">United States (.com)</option>
                        <option value="eu">Europe (.eu)</option>
                        <option value="au">Australia (.com.au)</option>
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {conn.configSource === "workspace" ? (
                      <button
                        type="button"
                        disabled={savingSetup === conn.provider}
                        onClick={() => void handleResetSetup(conn.provider)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-600 hover:bg-stone-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Clear Saved Setup
                      </button>
                    ) : (
                      <span className="text-[10px] text-stone-400">
                        Encrypted per workspace (AES-256)
                      </span>
                    )}

                    <button
                      type="submit"
                      disabled={savingSetup === conn.provider}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141210] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 cursor-pointer disabled:opacity-50"
                    >
                      {savingSetup === conn.provider && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      Save Credentials
                    </button>
                  </div>
                </form>
              )}

              {isConnected && confirmDisconnect === conn.provider && (
                <div className="rounded-xl border border-red-200 bg-red-50/90 p-3 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-red-900">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <p>
                      Disconnect {meta.label} and clear saved credentials + imported leads for this provider so you can connect another account cleanly?
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(null)}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyDisconnect === conn.provider}
                      onClick={() => void handleConfirmedDisconnect(conn.provider)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                    >
                      {busyDisconnect === conn.provider && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      Confirm Disconnect
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-orange-100/80">
              {conn.provider === "zoho" && !isConnected ? (
                <select
                  aria-label="Zoho Region"
                  value={zohoRegionByProvider}
                  onChange={(e) => setZohoRegionByProvider(e.target.value)}
                  className="rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-medium"
                >
                  <option value="in">India (.in)</option>
                  <option value="com">US (.com)</option>
                  <option value="eu">Europe (.eu)</option>
                  <option value="au">Australia (.com.au)</option>
                </select>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-stone-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#EA580C]" />
                  Workspace Isolated OAuth
                </span>
              )}

              <div className="flex items-center gap-2">
                {!isConnected && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSetup((prev) => ({
                        ...prev,
                        [conn.provider]: !prev[conn.provider],
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-orange-50 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>App Keys</span>
                  </button>
                )}

                {isConnected ? (
                  <button
                    type="button"
                    disabled={busyDisconnect === conn.provider}
                    onClick={() => setConfirmDisconnect(conn.provider)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    <span>Disconnect &amp; Switch</span>
                  </button>
                ) : conn.configured ? (
                  <a
                    href={connectHref}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                  >
                    <span>
                      Connect {conn.provider === "hubspot" ? "HubSpot" : "Zoho"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSetup((prev) => ({
                        ...prev,
                        [conn.provider]: true,
                      }));
                      setSetupMessage({
                        provider: conn.provider,
                        type: "err",
                        text: `Add ${meta.label} Client ID & Client Secret below (or in server .env.local) and click Save Credentials first.`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                  >
                    <span>
                      Connect {conn.provider === "hubspot" ? "HubSpot" : "Zoho"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
