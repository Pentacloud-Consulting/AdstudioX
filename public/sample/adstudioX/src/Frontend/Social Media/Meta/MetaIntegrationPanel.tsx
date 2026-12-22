"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  Unlink,
} from "lucide-react";

export type MetaPlatform = "facebook" | "instagram";

interface SanitizedConnection {
  id: string;
  platform: MetaPlatform;
  authMethod: string;
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  grantedScopes: string[];
  status: "connected" | "expired" | "revoked" | "disconnected";
  lastError?: string | null;
  tokenExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CandidateAccount {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  tasks?: string[];
  alreadyConnected: boolean;
}

interface ConnectionsResponse {
  workspace: { id: string; name: string };
  databaseConfigured: boolean;
  metaConfigured: boolean;
  graphVersion: string;
  igLoginFlow: string;
  connections: SanitizedConnection[];
}

interface MetaIntegrationPanelProps {
  platform: MetaPlatform;
  title: string;
  apiNote: string;
  description: string;
}

export default function MetaIntegrationPanel({
  platform,
  title,
  apiNote,
  description,
}: MetaIntegrationPanelProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const paramOauthErr = searchParams.get("oauth_error");
  const paramSelection =
    searchParams.get("platform") === platform
      ? searchParams.get("selection")
      : null;

  const [loading, setLoading] = useState(true);
  const [metaState, setMetaState] = useState<ConnectionsResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(paramOauthErr);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Pending OAuth account selection state
  const [selectionId, setSelectionId] = useState<string | null>(paramSelection);
  const [candidates, setCandidates] = useState<CandidateAccount[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(
    Boolean(paramSelection)
  );
  const [savingSelection, setSavingSelection] = useState(false);

  // Row-level busy states
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadConnections = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/integrations/meta/connections?platform=${platform}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as ConnectionsResponse & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to load workspace connections.");
        setLoading(false);
        return;
      }
      setMetaState(data);
    } catch {
      setErrorMsg("Unable to load connection status from server.");
    } finally {
      setLoading(false);
    }
  }, [platform]);

  useEffect(() => {
    let active = true;
    fetch(`/api/integrations/meta/connections?platform=${platform}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = (await res.json()) as ConnectionsResponse & {
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load workspace connections.");
          return;
        }
        setMetaState(data);
      })
      .catch(() => {
        if (active) setErrorMsg("Unable to load connection status from server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platform]);

  // Fetch candidate Meta accounts when returning from OAuth with ?selection=...
  useEffect(() => {
    if (!paramSelection) return;
    let active = true;
    const endpoint =
      platform === "facebook"
        ? `/api/integrations/meta/facebook/pages?selection=${encodeURIComponent(
            paramSelection
          )}`
        : `/api/integrations/meta/instagram/accounts?selection=${encodeURIComponent(
            paramSelection
          )}`;

    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as {
          candidates?: CandidateAccount[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(
            data.error || "Could not load authorized Meta accounts."
          );
          setSelectionId(null);
          return;
        }
        const list = data.candidates || [];
        setSelectionId(paramSelection);
        setCandidates(list);
        setSelectedIds(list.map((c) => c.externalAccountId));
      })
      .catch(() => {
        if (active) setErrorMsg("Failed to fetch authorized Meta accounts.");
      })
      .finally(() => {
        if (active) setLoadingCandidates(false);
      });

    return () => {
      active = false;
    };
  }, [platform, paramSelection]);

  const clearOAuthQuery = () => {
    const tab = platform === "facebook" ? "fb" : "instagram";
    router.replace(`/dashboard?tab=${tab}`);
  };

  const handleToggleCandidate = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveSelection = async () => {
    if (!selectionId || selectedIds.length === 0) return;
    setSavingSelection(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const endpoint =
        platform === "facebook"
          ? "/api/integrations/meta/facebook/pages"
          : "/api/integrations/meta/instagram/accounts";

      const payload =
        platform === "facebook"
          ? { selectionId, selectedPageIds: selectedIds }
          : { selectionId, selectedAccountIds: selectedIds };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        connections?: SanitizedConnection[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to connect selected accounts.");
        return;
      }

      setSelectionId(null);
      setCandidates([]);
      setStatusMsg(
        `Connected ${data.connections?.length || selectedIds.length} ${
          platform === "facebook" ? "Facebook Page(s)" : "Instagram account(s)"
        } to ${metaState?.workspace.name || "your workspace"}.`
      );
      clearOAuthQuery();
      await loadConnections();
    } catch {
      setErrorMsg("Network error saving selected accounts.");
    } finally {
      setSavingSelection(false);
    }
  };

  const handleVerifyConnection = async (id: string) => {
    setBusyId(id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/integrations/meta/connections/${id}`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        connection?: SanitizedConnection;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to verify connection.");
        return;
      }
      if (data.connection) {
        setStatusMsg(
          `${data.connection.accountName} status: ${data.connection.status}.`
        );
      }
      await loadConnections();
    } catch {
      setErrorMsg("Network error verifying connection.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (id: string, name: string) => {
    setBusyId(id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/integrations/meta/connections/${id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to disconnect account.");
        return;
      }
      setStatusMsg(`Disconnected ${name} and purged stored credentials.`);
      await loadConnections();
    } catch {
      setErrorMsg("Network error disconnecting account.");
    } finally {
      setBusyId(null);
    }
  };

  const connectHref =
    platform === "facebook"
      ? "/api/integrations/meta/facebook/connect"
      : "/api/integrations/meta/instagram/connect";

  const connections = metaState?.connections || [];
  const activeCount = connections.filter((c) => c.status === "connected").length;
  const needsAttentionCount = connections.filter(
    (c) => c.status === "expired" || c.status === "revoked"
  ).length;

  return (
    <div className="space-y-6">
      {/* Main Integration Header Card */}
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-orange-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C]">
                <Share2 className="w-3 h-3" />
                <span>{apiNote}</span>
              </span>
              {metaState && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-50 border border-stone-200 text-[11px] font-medium text-stone-600">
                  <ShieldCheck className="w-3 h-3 text-[#EA580C]" />
                  <span>Workspace: {metaState.workspace.name}</span>
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
              {title}
            </h1>
            <p className="text-sm text-stone-500 mt-1 max-w-2xl">
              {description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href={connectHref}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all cursor-pointer"
            >
              <span>
                {connections.length > 0
                  ? `Reconnect / Add ${
                      platform === "facebook" ? "Facebook" : "Instagram"
                    }`
                  : `Connect ${
                      platform === "facebook" ? "Facebook" : "Instagram"
                    }`}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <Link
              href="/publisher"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-colors"
            >
              <span>Open Publisher</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Status Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-xs">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-stone-500 block mb-1">Connection Status</span>
            <strong className="text-sm text-[#141210]">
              {loading
                ? "Checking..."
                : activeCount > 0
                ? `${activeCount} Active Account${activeCount > 1 ? "s" : ""}`
                : needsAttentionCount > 0
                ? "Reconnect Required"
                : "Not Connected"}
            </strong>
          </div>
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-stone-500 block mb-1">OAuth Flow</span>
            <strong className="text-sm text-[#EA580C]">
              {platform === "facebook"
                ? "Meta OAuth 2.0 (Pages)"
                : metaState?.igLoginFlow === "instagram_login"
                ? "Instagram Business Login"
                : "Meta OAuth (Page-Linked IG)"}
            </strong>
          </div>
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <span className="text-stone-500 block mb-1">Credential Custody</span>
            <strong className="text-sm text-[#141210]">
              AES-256-GCM Encrypted Server-Side
            </strong>
          </div>
        </div>

        {/* Server Configuration Warnings (Safe Diagnostics, Never Exposes Secrets) */}
        {metaState && (!metaState.databaseConfigured || !metaState.metaConfigured) && (
          <div className="mt-5 rounded-xl bg-amber-50/80 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Server Environment Setup Needed</p>
              {!metaState.databaseConfigured && (
                <p>
                  <code>MONGODB_URI</code> is not configured on the server. Add it
                  to persist workspace OAuth connections and publishing history.
                </p>
              )}
              {!metaState.metaConfigured && (
                <p>
                  Platform Meta credentials (<code>META_APP_ID</code> and{" "}
                  <code>META_APP_SECRET</code>) are not configured on the server.
                </p>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700 flex items-start justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-500 hover:text-red-700 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusMsg}</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Pending OAuth Account Selection Drawer */}
      {selectionId && (
        <div className="rounded-[24px] bg-[#FFF9F4] border border-orange-300/80 p-6 sm:p-7 shadow-[0_14px_40px_-18px_rgba(234,88,12,0.22)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-orange-200/70">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#EA580C]">
                Step 2 · Account Selection
              </span>
              <h2 className="text-lg sm:text-xl font-semibold text-[#141210] mt-0.5">
                {platform === "facebook"
                  ? "Select Facebook Pages to Connect"
                  : "Select Instagram Professional Accounts"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectionId(null);
                setCandidates([]);
                clearOAuthQuery();
              }}
              className="text-xs font-medium text-stone-500 hover:text-[#141210] cursor-pointer self-start sm:self-auto"
            >
              Cancel
            </button>
          </div>

          {loadingCandidates ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
              <span>Loading authorized accounts from Meta...</span>
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-6 text-xs text-stone-600 space-y-2">
              <p className="font-semibold text-[#141210]">
                No eligible{" "}
                {platform === "facebook"
                  ? "Facebook Pages"
                  : "Instagram Professional accounts"}{" "}
                were returned.
              </p>
              <p>
                {platform === "facebook"
                  ? "Ensure your Meta user manages at least one Facebook Page and granted the Pages permissions during authorization."
                  : "Ensure your Instagram account is a Business or Creator account (and linked to a Facebook Page if using Facebook Login)."}
              </p>
            </div>
          ) : (
            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {candidates.map((cand) => {
                  const isChecked = selectedIds.includes(
                    cand.externalAccountId
                  );
                  return (
                    <button
                      key={cand.externalAccountId}
                      type="button"
                      onClick={() =>
                        handleToggleCandidate(cand.externalAccountId)
                      }
                      className={`text-left rounded-2xl p-4 border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        isChecked
                          ? "bg-white border-[#EA580C] shadow-[0_8px_24px_-12px_rgba(234,88,12,0.28)]"
                          : "bg-white/70 border-orange-200/70 hover:bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#141210] truncate">
                            {cand.accountName}
                          </span>
                          {cand.alreadyConnected && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[10px] font-semibold text-[#EA580C]">
                              Connected
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                          {cand.username ? `@${cand.username} · ` : ""}
                          ID: {cand.externalAccountId}
                          {cand.linkedPageName
                            ? ` · Page: ${cand.linkedPageName}`
                            : ""}
                        </div>
                      </div>

                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          isChecked
                            ? "bg-[#EA580C] border-[#EA580C] text-white"
                            : "bg-white border-stone-300"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-stone-500">
                  {selectedIds.length} of {candidates.length} selected
                </span>
                <button
                  type="button"
                  disabled={savingSelection || selectedIds.length === 0}
                  onClick={handleSaveSelection}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
                >
                  {savingSelection && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Connect Selected Accounts</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Connected Workspace Accounts List */}
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)]">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-orange-100">
          <div>
            <h2 className="text-base font-semibold text-[#141210]">
              Connected{" "}
              {platform === "facebook"
                ? "Facebook Pages"
                : "Instagram Professional Accounts"}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Scoped exclusively to{" "}
              <strong className="text-[#141210]">
                {metaState?.workspace.name || "this workspace"}
              </strong>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={loadConnections}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBF7] border border-orange-200/80 text-xs font-medium text-stone-600 hover:text-[#EA580C] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-500">
            <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
            <span>Loading connected accounts...</span>
          </div>
        ) : connections.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Unlink className="w-6 h-6 text-orange-300 mx-auto" />
            <p className="text-sm font-semibold text-[#141210]">
              No{" "}
              {platform === "facebook"
                ? "Facebook Pages"
                : "Instagram accounts"}{" "}
              connected yet
            </p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Click{" "}
              <strong className="text-[#EA580C]">
                Connect {platform === "facebook" ? "Facebook" : "Instagram"}
              </strong>{" "}
              above to authorize via Meta and choose which accounts belong to
              this workspace.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-orange-100">
            {connections.map((conn) => {
              const isBusy = busyId === conn.id;
              const statusColor =
                conn.status === "connected"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-red-50 text-red-700 border-red-200";

              return (
                <div
                  key={conn.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#141210]">
                        {conn.accountName}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${statusColor}`}
                      >
                        {conn.status}
                      </span>
                    </div>
                    <div className="text-xs text-stone-500">
                      {conn.username ? `@${conn.username} · ` : ""}
                      ID: {conn.externalAccountId}
                      {conn.linkedPageName
                        ? ` · Linked Page: ${conn.linkedPageName}`
                        : ""}
                    </div>
                    {conn.lastError && (
                      <p className="text-[11px] text-red-600">
                        {conn.lastError}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(conn.status === "expired" || conn.status === "revoked") && (
                      <a
                        href={connectHref}
                        className="px-3 py-1.5 rounded-xl bg-[#EA580C] text-white text-xs font-semibold"
                      >
                        Reconnect
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleVerifyConnection(conn.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBF7] border border-orange-200 text-xs font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleDisconnect(conn.id, conn.accountName)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-orange-200 text-xs font-medium text-stone-600 hover:border-red-300 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
