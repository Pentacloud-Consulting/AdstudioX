"use client";

import React, { useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, ShieldCheck, Unplug } from "lucide-react";
import type { CrmProvider, CrmPublicConnection } from "@/Backend/CRM/crm.types";

interface CrmConnectorsCardProps {
  connections: CrmPublicConnection[];
  loading: boolean;
  onDisconnect: (provider: CrmProvider) => Promise<void>;
}

const PROVIDER_META: Record<
  CrmProvider,
  { label: string; subtitle: string; envHint: string }
> = {
  hubspot: {
    label: "HubSpot CRM",
    subtitle: "OAuth 2.0 · Read contact lists & segments for zero-retention audience sync.",
    envHint: "HUBSPOT_CLIENT_ID / HUBSPOT_CLIENT_SECRET",
  },
  zoho: {
    label: "Zoho CRM",
    subtitle: "OAuth 2.0 · Sync Contacts, Leads, and custom views directly to Meta or LinkedIn.",
    envHint: "ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET",
  },
};

export default function CrmConnectorsCard({
  connections,
  loading,
  onDisconnect,
}: CrmConnectorsCardProps): React.ReactElement {
  const [zohoRegion, setZohoRegion] = useState("in");
  const [busyProvider, setBusyProvider] = useState<CrmProvider | null>(null);

  const handleDisconnect = async (provider: CrmProvider) => {
    setBusyProvider(provider);
    try {
      await onDisconnect(provider);
    } finally {
      setBusyProvider(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
        <span>Loading CRM connector statuses...</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {connections.map((conn) => {
        const meta = PROVIDER_META[conn.provider];
        const isConnected = conn.status === "connected";
        const connectHref =
          conn.provider === "zoho"
            ? `/api/crm/connect?provider=zoho&region=${encodeURIComponent(zohoRegion)}`
            : "/api/crm/connect?provider=hubspot";

        return (
          <div
            key={conn.provider}
            className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#141210]">
                  {meta.label}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                    isConnected
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-white text-stone-500 border-orange-200"
                  }`}
                >
                  {isConnected && <CheckCircle2 className="w-3 h-3" />}
                  {isConnected ? "Connected" : "Not Connected"}
                </span>
              </div>
              <p className="text-xs text-stone-500 leading-relaxed">
                {meta.subtitle}
              </p>
              {isConnected && conn.accountLabel && (
                <p className="text-[11px] font-semibold text-[#141210]">
                  Account: {conn.accountLabel}
                </p>
              )}
              {!conn.configured && !isConnected && (
                <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  Server env needed: <code className="font-mono">{meta.envHint}</code>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-orange-100">
              {conn.provider === "zoho" && !isConnected ? (
                <select
                  aria-label="Zoho Region"
                  value={zohoRegion}
                  onChange={(e) => setZohoRegion(e.target.value)}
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
                  In-memory SHA-256 hashing
                </span>
              )}

              {isConnected ? (
                <button
                  type="button"
                  disabled={busyProvider === conn.provider}
                  onClick={() => void handleDisconnect(conn.provider)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              ) : (
                <a
                  href={connectHref}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  <span>Connect {conn.provider === "hubspot" ? "HubSpot" : "Zoho"}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

