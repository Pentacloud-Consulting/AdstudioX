"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { CrmProvider, CrmPublicConnection } from "@/Backend/CRM/crm.types";
import CrmConnectorsCard from "./sections/CrmConnectorsCard";
import CrmListSyncCard from "./sections/CrmListSyncCard";
import CrmOAuthSetupGuide from "./sections/CrmOAuthSetupGuide";
import CrmSyncHistoryCard from "./sections/CrmSyncHistoryCard";

interface CrmAudienceBuilderPageProps {
  onOpenLinkedInBuilder: () => void;
}

export default function CrmAudienceBuilderPage({
  onOpenLinkedInBuilder,
}: CrmAudienceBuilderPageProps): React.ReactElement {
  const [connections, setConnections] = useState<CrmPublicConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/crm/status", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        connections?: CrmPublicConnection[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to load CRM connectors.");
        return;
      }
      setError(null);
      setConnections(data.connections || []);
    } catch {
      setError("Network error loading CRM connectors.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/crm/status", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: {
            ok?: boolean;
            connections?: CrmPublicConnection[];
            error?: string;
          };
        }) => {
          if (!active) return;
          if (!ok || !data.ok) {
            setError(data.error || "Failed to load CRM connectors.");
            return;
          }
          setError(null);
          setConnections(data.connections || []);
        }
      )
      .catch(() => {
        if (active) setError("Network error loading CRM connectors.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDisconnect = async (provider: CrmProvider) => {
    await fetch("/api/crm/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    });
    await refreshStatus();
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
            Growth &amp; Insights · Zero Retention
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            Audience Builder &amp; CRM Sync
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Connect HubSpot or Zoho CRM, hash contact lists in memory with SHA-256, and sync directly to Meta Custom Audiences or LinkedIn Matched Audiences.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLinkedInBuilder}
          className="px-4 py-2.5 rounded-xl bg-white border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 cursor-pointer self-start sm:self-center"
        >
          Open LinkedIn CSV Builder
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <CrmOAuthSetupGuide />

      <CrmConnectorsCard
        connections={connections}
        loading={loading}
        onDisconnect={handleDisconnect}
      />

      <CrmListSyncCard
        connections={connections}
        onSynced={() => setSyncVersion((v) => v + 1)}
      />

      <CrmSyncHistoryCard refreshKey={syncVersion} />
    </section>
  );
}

