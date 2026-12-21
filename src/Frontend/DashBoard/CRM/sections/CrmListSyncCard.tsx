"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, RefreshCw, Send } from "lucide-react";
import type {
  CrmAudienceSyncResult,
  CrmContactList,
  CrmProvider,
  CrmPublicConnection,
  CrmSyncDestination,
} from "@/Backend/CRM/crm.types";

interface CrmListSyncCardProps {
  connections: CrmPublicConnection[];
  onSynced?: () => void;
}

export default function CrmListSyncCard({
  connections,
  onSynced,
}: CrmListSyncCardProps): React.ReactElement {
  const connectedProviders = connections
    .filter((c) => c.status === "connected")
    .map((c) => c.provider);

  const [provider, setProvider] = useState<CrmProvider>(
    connectedProviders[0] ?? "hubspot"
  );
  const [lists, setLists] = useState<CrmContactList[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [selectedListId, setSelectedListId] = useState("");
  const [destination, setDestination] = useState<CrmSyncDestination>("meta");
  const [adAccountId, setAdAccountId] = useState("");
  const [audienceName, setAudienceName] = useState("AdStudioX CRM Audience");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CrmAudienceSyncResult | null>(null);

  const activeIsConnected = connectedProviders.includes(provider);

  useEffect(() => {
    if (!activeIsConnected) {
      return;
    }
    let active = true;
    fetch(`/api/crm/lists?provider=${encodeURIComponent(provider)}`, {
      cache: "no-store",
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(
        ({
          ok,
          data,
        }: {
          ok: boolean;
          data: { ok?: boolean; lists?: CrmContactList[]; error?: string };
        }) => {
          if (!active) return;
          if (!ok || !data.ok) {
            setError(data.error || "Failed to load CRM lists.");
            return;
          }
          setError(null);
          const nextLists = data.lists || [];
          setLists(nextLists);
          if (nextLists.length > 0) {
            setSelectedListId((prev) => prev || nextLists[0].id);
          }
        }
      )
      .catch(() => {
        if (active) setError("Network error loading CRM lists.");
      })
      .finally(() => {
        if (active) setLoadingLists(false);
      });
    return () => {
      active = false;
    };
  }, [provider, activeIsConnected]);

  const handleRefreshLists = async () => {
    if (!activeIsConnected) return;
    setLoadingLists(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/crm/lists?provider=${encodeURIComponent(provider)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        lists?: CrmContactList[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to refresh CRM lists.");
        return;
      }
      setLists(data.lists || []);
    } catch {
      setError("Network error refreshing CRM lists.");
    } finally {
      setLoadingLists(false);
    }
  };

  const handleSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListId || !adAccountId.trim() || !audienceName.trim()) return;
    setSyncing(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/crm/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          listId: selectedListId,
          destination,
          adAccountId: adAccountId.trim(),
          audienceName: audienceName.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        result?: CrmAudienceSyncResult;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.result) {
        setError(data.error || "Audience sync failed.");
        return;
      }
      setResult(data.result);
      onSynced?.();
    } catch {
      setError("Network error during CRM audience sync.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSync(e)}
      className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#141210]">
            One-Click CRM Audience Sync
          </h3>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Fetches contact emails in memory, hashes with SHA-256, and pushes directly to Meta Custom Audiences or LinkedIn Matched Audiences (zero retention).
          </p>
        </div>
        {activeIsConnected && (
          <button
            type="button"
            disabled={loadingLists}
            onClick={() => void handleRefreshLists()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loadingLists ? "animate-spin" : ""}`} />
            Refresh Lists
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            CRM Source
          </label>
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value as CrmProvider);
              setLists([]);
              setSelectedListId("");
            }}
            className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
          >
            <option value="hubspot">HubSpot CRM</option>
            <option value="zoho">Zoho CRM</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            Contact List / Segment
          </label>
          <select
            value={selectedListId}
            disabled={!activeIsConnected || lists.length === 0}
            onChange={(e) => setSelectedListId(e.target.value)}
            className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2 disabled:bg-stone-100"
          >
            {!activeIsConnected ? (
              <option value="">Connect {provider} first</option>
            ) : lists.length === 0 ? (
              <option value="">Loading lists...</option>
            ) : (
              lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.estimatedCount !== null ? ` (~${l.estimatedCount})` : ""}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            Target Platform
          </label>
          <select
            value={destination}
            onChange={(e) => setDestination(e.target.value as CrmSyncDestination)}
            className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
          >
            <option value="meta">Meta Custom Audience (FB / IG)</option>
            <option value="linkedin">LinkedIn Matched Audience</option>
          </select>
        </div>

        <div>
          <label className="block font-semibold text-[#141210] mb-1">
            {destination === "meta" ? "Meta Ad Account ID" : "LinkedIn Ad Account ID"}
          </label>
          <input
            type="text"
            value={adAccountId}
            onChange={(e) => setAdAccountId(e.target.value)}
            placeholder={destination === "meta" ? "act_123456789" : "561751222"}
            className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block font-semibold text-[#141210] mb-1">
            Audience Name
          </label>
          <input
            type="text"
            value={audienceName}
            onChange={(e) => setAudienceName(e.target.value)}
            className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2"
          />
        </div>
      </div>

      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            <span>Audience synced (ID: {result.remoteAudienceId})</span>
          </div>
          <p>
            Fetched: <strong>{result.fetchedCount}</strong> · Hashed:{" "}
            <strong>{result.validHashedCount}</strong> · Skipped:{" "}
            <strong>{result.skippedInvalidCount}</strong> · Succeeded:{" "}
            <strong>{result.succeededCount}</strong> · Failed:{" "}
            <strong>{result.failedCount}</strong>
          </p>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={
            syncing ||
            !activeIsConnected ||
            !selectedListId ||
            !adAccountId.trim() ||
            !audienceName.trim()
          }
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-50"
        >
          {syncing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          <span>{syncing ? "Syncing..." : "Hash & Sync Audience"}</span>
        </button>
      </div>
    </form>
  );
}

