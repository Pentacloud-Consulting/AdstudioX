"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import MetaPlatformDashboard from "@/Frontend/Social Media/Meta/MetaPlatformDashboard";

export type MetaSubTab = "meta" | "fb" | "instagram";

interface SanitizedConnection {
  id: string;
  platform: "facebook" | "instagram";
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

interface DiscoveredAccount {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  tasks?: string[];
  connected: boolean;
}

interface CandidateAccount {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  alreadyConnected: boolean;
}

interface MetaStatusPayload {
  workspace: { id: string; name: string };
  databaseConfigured: boolean;
  graphVersion: string;
  appConfigured: boolean;
  maskedAppId: string | null;
  fbLoginConfigId: string | null;
  igLoginFlow: "facebook_login" | "instagram_login" | "unified_login";
  hasIgAppConfig: boolean;
  maskedIgAppId: string | null;
  redirectUris: {
    meta: string;
    facebook: string;
    instagram: string;
  };
  metaConnected: boolean;
  metaAccount: {
    metaUserId: string;
    metaUserName: string;
    metaPictureUrl?: string;
    grantedScopes: string[];
    status: "connected" | "expired" | "revoked" | "disconnected";
    lastError?: string | null;
    tokenExpiresAt?: string | null;
    updatedAt: string;
  } | null;
  facebookCount: number;
  instagramCount: number;
}

interface MetaIntegrationHubProps {
  activeSubTab: MetaSubTab;
  onChangeSubTab: (tab: MetaSubTab) => void;
  onMetaConnectionChange?: (connected: boolean) => void;
}

function emitMetaStatusChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("adstudiox:meta-status-changed"));
  }
}

export default function MetaIntegrationHub({
  activeSubTab,
  onChangeSubTab,
  onMetaConnectionChange,
}: MetaIntegrationHubProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const paramOauthErr = searchParams.get("oauth_error");
  const paramConnected = searchParams.get("connected");
  const paramFbSynced = searchParams.get("fb_synced");
  const paramIgSynced = searchParams.get("ig_synced");
  const paramSelection = searchParams.get("selection");
  const paramPlatform = searchParams.get("platform");

  const initialConnectedMsg = (() => {
    if (paramConnected !== "1") return null;
    const fbCount =
      paramFbSynced !== null && !Number.isNaN(Number(paramFbSynced))
        ? Number(paramFbSynced)
        : null;
    const igCount =
      paramIgSynced !== null && !Number.isNaN(Number(paramIgSynced))
        ? Number(paramIgSynced)
        : null;
    if (fbCount !== null && igCount !== null && (fbCount > 0 || igCount > 0)) {
      return `Meta account connected! Automatically synced ${fbCount} Facebook Page(s) and ${igCount} Instagram Business account(s) for this workspace.`;
    }
    return "Meta account connected! Facebook and Instagram tabs are now unlocked.";
  })();

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<MetaStatusPayload | null>(null);
  const [connections, setConnections] = useState<SanitizedConnection[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(paramOauthErr);
  const [successMsg, setSuccessMsg] = useState<string | null>(
    initialConnectedMsg
  );

  // Meta App Setup Form
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [appIdInput, setAppIdInput] = useState("");
  const [appSecretInput, setAppSecretInput] = useState("");
  const [fbConfigIdInput, setFbConfigIdInput] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [igLoginFlow, setIgLoginFlow] = useState<
    "facebook_login" | "instagram_login" | "unified_login"
  >("facebook_login");
  const [igAppIdInput, setIgAppIdInput] = useState("");
  const [igAppSecretInput, setIgAppSecretInput] = useState("");
  const [savingSetup, setSavingSetup] = useState(false);
  const [setupFieldErrors, setSetupFieldErrors] = useState<{
    appId?: string;
    appSecret?: string;
    configId?: string;
  }>({});
  const [copiedUri, setCopiedUri] = useState(false);

  // Meta Account Discovery (Facebook Pages & Instagram Accounts)
  const [discoveringPlatform, setDiscoveringPlatform] = useState<
    "facebook" | "instagram" | null
  >(null);
  const [discoveredPlatform, setDiscoveredPlatform] = useState<
    "facebook" | "instagram" | null
  >(null);
  const [discovered, setDiscovered] = useState<DiscoveredAccount[] | null>(null);
  const [selectedDiscoverIds, setSelectedDiscoverIds] = useState<string[]>([]);
  const [connectingAccounts, setConnectingAccounts] = useState(false);

  // Direct IG Login pending selection (if user uses instagram_login flow)
  const [igSelectionId, setIgSelectionId] = useState<string | null>(
    paramPlatform === "instagram" ? paramSelection : null
  );
  const [igCandidates, setIgCandidates] = useState<CandidateAccount[]>([]);
  const [igSelectedIds, setIgSelectedIds] = useState<string[]>([]);
  const [savingIgSelection, setSavingIgSelection] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDisconnectMeta, setConfirmDisconnectMeta] = useState(false);
  const [disconnectingMeta, setDisconnectingMeta] = useState(false);
  const [resettingSetup, setResettingSetup] = useState(false);
  const [showAdsSetupPanel, setShowAdsSetupPanel] = useState(false);
  const [adsTokenInput, setAdsTokenInput] = useState("");
  const [savingAdsToken, setSavingAdsToken] = useState(false);

  const refreshAll = async () => {
    try {
      const [statusRes, connRes] = await Promise.all([
        fetch("/api/integrations/meta/status", { cache: "no-store" }),
        fetch("/api/integrations/meta/connections", { cache: "no-store" }),
      ]);
      if (statusRes.ok) {
        const sData = (await statusRes.json()) as MetaStatusPayload;
        setStatus(sData);
        setIgLoginFlow(sData.igLoginFlow || "facebook_login");
        setFbConfigIdInput(sData.fbLoginConfigId || "");
        onMetaConnectionChange?.(sData.metaConnected);
      }
      if (connRes.ok) {
        const cData = (await connRes.json()) as {
          connections?: SanitizedConnection[];
        };
        setConnections(cData.connections || []);
      }
    } catch {
      setErrorMsg("Unable to load Meta integration state.");
    } finally {
      setLoading(false);
    }
  };

  const onMetaConnectionChangeRef = useRef(onMetaConnectionChange);
  useEffect(() => {
    onMetaConnectionChangeRef.current = onMetaConnectionChange;
  }, [onMetaConnectionChange]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/integrations/meta/status", { cache: "no-store" }),
      fetch("/api/integrations/meta/connections", { cache: "no-store" }),
    ])
      .then(async ([statusRes, connRes]) => {
        if (!active) return;
        if (statusRes.ok) {
          const sData = (await statusRes.json()) as MetaStatusPayload;
          setStatus(sData);
          setIgLoginFlow(sData.igLoginFlow || "facebook_login");
          setFbConfigIdInput(sData.fbLoginConfigId || "");
          onMetaConnectionChangeRef.current?.(sData.metaConnected);
          if (paramConnected === "1") {
            emitMetaStatusChanged();
          }
        }
        if (connRes.ok) {
          const cData = (await connRes.json()) as {
            connections?: SanitizedConnection[];
          };
          setConnections(cData.connections || []);
        }
      })
      .catch(() => {
        if (active) setErrorMsg("Unable to load Meta integration state.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paramConnected]);

  // Handle direct Instagram Business Login pending selection if present
  useEffect(() => {
    if (!paramSelection || paramPlatform !== "instagram") return;
    let active = true;
    fetch(
      `/api/integrations/meta/instagram/accounts?selection=${encodeURIComponent(
        paramSelection
      )}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!active) return;
        const data = (await res.json()) as {
          candidates?: CandidateAccount[];
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(data.error || "Could not load Instagram accounts.");
          setIgSelectionId(null);
          return;
        }
        const list = data.candidates || [];
        setIgSelectionId(paramSelection);
        setIgCandidates(list);
        setIgSelectedIds(list.map((c) => c.externalAccountId));
      })
      .catch(() => {
        if (active) setErrorMsg("Failed to fetch Instagram candidate accounts.");
      });
    return () => {
      active = false;
    };
  }, [paramSelection, paramPlatform]);

  const handleCopyRedirect = async (uri: string) => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveAppSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedAppId = appIdInput.trim();
    const trimmedSecret = appSecretInput.trim();
    const trimmedConfigId = fbConfigIdInput.trim();
    const isEditing = Boolean(status?.appConfigured);

    const nextErrors: {
      appId?: string;
      appSecret?: string;
      configId?: string;
    } = {};

    if (!isEditing && !trimmedAppId) {
      nextErrors.appId =
        "Meta App ID is required (Meta for Developers → App Settings → Basic).";
    } else if (trimmedAppId && !/^\d{5,30}$/.test(trimmedAppId)) {
      nextErrors.appId = "Meta App ID must contain numeric digits only.";
    }

    if (!isEditing && !trimmedSecret) {
      nextErrors.appSecret =
        "Meta App Secret is required (Meta for Developers → App Settings → Basic).";
    }

    if (trimmedConfigId && !/^\d{5,30}$/.test(trimmedConfigId)) {
      nextErrors.configId =
        "Configuration ID (config_id) must contain numeric digits only.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setSetupFieldErrors(nextErrors);
      setErrorMsg(
        nextErrors.appId ||
          nextErrors.appSecret ||
          nextErrors.configId ||
          "Please review the required Meta App setup fields below."
      );
      return;
    }

    setSetupFieldErrors({});
    setSavingSetup(true);

    try {
      const res = await fetch("/api/integrations/meta/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId: trimmedAppId,
          appSecret: trimmedSecret,
          fbLoginConfigId: trimmedConfigId,
          igLoginFlow,
          igAppId: igAppIdInput.trim() || undefined,
          igAppSecret: igAppSecretInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to save Meta App configuration.");
        return;
      }

      setAppIdInput("");
      setAppSecretInput("");
      setIgAppSecretInput("");
      setSetupFieldErrors({});
      setShowSetupForm(false);
      setSuccessMsg(
        "Meta App configuration saved and encrypted. Next step: click Connect Meta Account below to authorize your Facebook Pages and Instagram accounts."
      );
      await refreshAll();
    } catch {
      setErrorMsg("Network error saving Meta setup.");
    } finally {
      setSavingSetup(false);
    }
  };

  const performWorkspaceMetaReset = async (mode: "logout" | "credentials") => {
    const setBusy =
      mode === "logout" ? setDisconnectingMeta : setResettingSetup;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/integrations/meta/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetAppConfig: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        revokedOnMeta?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ||
            (mode === "logout"
              ? "Failed to disconnect Meta account."
              : "Failed to remove Meta App credentials.")
        );
        return;
      }

      setConfirmDisconnectMeta(false);
      setShowSetupForm(false);
      setSetupFieldErrors({});
      setAppIdInput("");
      setAppSecretInput("");
      setFbConfigIdInput("");
      setIgAppIdInput("");
      setIgAppSecretInput("");
      setIgLoginFlow("facebook_login");
      setDiscovered(null);
      setDiscoveredPlatform(null);
      setSelectedDiscoverIds([]);
      setConnections([]);
      onChangeSubTab("meta");
      onMetaConnectionChange?.(false);
      setSuccessMsg(
        data.revokedOnMeta
          ? "Meta account logged out, permissions revoked on Meta, and all workspace Meta configuration & connected accounts were cleared. You can now set up a fresh Meta account."
          : "Meta account logged out and all workspace Meta configuration, tokens, and connected accounts were cleared. You can now set up a fresh Meta account."
      );
      emitMetaStatusChanged();
      await refreshAll();
      router.replace("/dashboard?tab=meta");
    } catch {
      setErrorMsg(
        mode === "logout"
          ? "Network error disconnecting Meta account."
          : "Network error removing Meta App credentials."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectMeta = () => performWorkspaceMetaReset("logout");
  const handleResetAppSetup = () => performWorkspaceMetaReset("credentials");

  const handleDiscoverAccounts = async (platform: "facebook" | "instagram") => {
    setDiscoveringPlatform(platform);
    setDiscoveredPlatform(null);
    setDiscovered(null);
    setSelectedDiscoverIds([]);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `/api/integrations/meta/discover?platform=${platform}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        accounts?: DiscoveredAccount[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to discover ${platform} accounts.`);
        return;
      }
      const list = data.accounts || [];
      setDiscoveredPlatform(platform);
      setDiscovered(list);
      setSelectedDiscoverIds(
        list.filter((a) => !a.connected).map((a) => a.externalAccountId)
      );
    } catch {
      setErrorMsg(`Network error discovering ${platform} accounts.`);
    } finally {
      setDiscoveringPlatform(null);
    }
  };

  const handleConnectDiscovered = async (platform: "facebook" | "instagram") => {
    if (selectedDiscoverIds.length === 0) return;
    setConnectingAccounts(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/integrations/meta/accounts/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          selectedAccountIds: selectedDiscoverIds,
        }),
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

      setDiscovered(null);
      setDiscoveredPlatform(null);
      setSelectedDiscoverIds([]);
      setSuccessMsg(
        `Connected ${data.connections?.length || 0} ${
          platform === "facebook"
            ? "Facebook Page(s)"
            : "Instagram Business Account(s)"
        } to your workspace.`
      );
      emitMetaStatusChanged();
      await refreshAll();
    } catch {
      setErrorMsg("Network error connecting selected accounts.");
    } finally {
      setConnectingAccounts(false);
    }
  };

  const handleCommitDirectIgSelection = async () => {
    if (!igSelectionId || igSelectedIds.length === 0) return;
    setSavingIgSelection(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/integrations/meta/instagram/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectionId: igSelectionId,
          selectedAccountIds: igSelectedIds,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to connect Instagram account.");
        return;
      }
      setIgSelectionId(null);
      setIgCandidates([]);
      setSuccessMsg("Instagram Business account connected to your workspace.");
      emitMetaStatusChanged();
      router.replace("/dashboard?tab=instagram");
      await refreshAll();
    } catch {
      setErrorMsg("Network error saving Instagram selection.");
    } finally {
      setSavingIgSelection(false);
    }
  };

  const handleVerifyConnection = async (id: string) => {
    setBusyId(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/integrations/meta/connections/${id}`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        connection?: SanitizedConnection;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || "Verification failed.");
        return;
      }
      if (data.connection) {
        setSuccessMsg(
          `${data.connection.accountName} status: ${data.connection.status}.`
        );
      }
      emitMetaStatusChanged();
      await refreshAll();
    } catch {
      setErrorMsg("Network error verifying account.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveAdsToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adsTokenInput.trim()) return;
    setSavingAdsToken(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/integrations/meta/ads-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adsToken: adsTokenInput.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        adAccountsCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to verify Meta Marketing API token.");
        return;
      }
      setAdsTokenInput("");
      setShowAdsSetupPanel(false);
      setSuccessMsg(
        `Meta Marketing API token verified (${data.adAccountsCount ?? 0} Ad Account(s) found).`
      );
      await refreshAll();
    } catch {
      setErrorMsg("Network error saving Marketing API token.");
    } finally {
      setSavingAdsToken(false);
    }
  };

  const handleDisconnectAccount = async (id: string, name: string) => {
    setBusyId(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/integrations/meta/connections/${id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to disconnect account.");
        return;
      }
      setDiscovered(null);
      setDiscoveredPlatform(null);
      setSuccessMsg(`Disconnected ${name} from this workspace.`);
      emitMetaStatusChanged();
      await refreshAll();
    } catch {
      setErrorMsg("Network error disconnecting account.");
    } finally {
      setBusyId(null);
    }
  };

  const metaConnected = Boolean(status?.metaConnected);
  const fbConnections = connections.filter(
    (c) => c.platform === "facebook" && c.status !== "disconnected"
  );
  const igConnections = connections.filter(
    (c) => c.platform === "instagram" && c.status !== "disconnected"
  );
  const hasFacebookTab = metaConnected && fbConnections.length > 0;
  const hasInstagramTab = metaConnected && igConnections.length > 0;

  const effectiveSubTab: MetaSubTab = !metaConnected
    ? "meta"
    : activeSubTab === "fb" && hasFacebookTab
    ? "fb"
    : activeSubTab === "instagram" && hasInstagramTab
    ? "instagram"
    : "meta";

  const activeRedirectUri =
    status?.igLoginFlow === "instagram_login" && effectiveSubTab === "instagram"
      ? status?.redirectUris.instagram
      : status?.redirectUris.meta;

  const isSetupVisible = !status?.appConfigured || showSetupForm;

  if (loading) {
    return (
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-12 flex items-center justify-center gap-2 text-xs text-stone-500">
        <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
        <span>Loading Meta integration...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Meta Header & Dynamic Tabs */}
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-orange-100">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C]">
                <span>Meta Graph API {status?.graphVersion || "v27.0"}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-50 border border-stone-200 text-[11px] font-medium text-stone-600">
                <ShieldCheck className="w-3 h-3 text-[#EA580C]" />
                <span>Per-Workspace Isolation</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold ${
                  metaConnected
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-stone-50 text-stone-600 border-stone-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    metaConnected ? "bg-emerald-500" : "bg-stone-400"
                  }`}
                />
                <span>
                  {metaConnected
                    ? `Connected (${status?.metaAccount?.metaUserName})`
                    : "Not Connected"}
                </span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
              Meta Integration
            </h1>
            <p className="text-sm text-stone-500 mt-1 max-w-2xl">
              Connect your own Meta account via OAuth 2.0 to unlock and
              independently manage Facebook Pages and Instagram Business
              Accounts for this workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {metaConnected && (
              <Link
                href="/publisher"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all"
              >
                <span>Open Publisher</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Sub-Tabs under Meta (Facebook & Instagram appear ONLY after Meta is connected) */}
        <div className="pt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/80 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setDiscovered(null);
                setDiscoveredPlatform(null);
                onChangeSubTab("meta");
              }}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                effectiveSubTab === "meta"
                  ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                  : "text-stone-600 hover:text-[#141210]"
              }`}
            >
              Account &amp; Setup
            </button>

            {hasFacebookTab && (
              <button
                type="button"
                onClick={() => {
                  setDiscovered(null);
                  setDiscoveredPlatform(null);
                  onChangeSubTab("fb");
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  effectiveSubTab === "fb"
                    ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                    : "text-stone-600 hover:text-[#141210]"
                }`}
              >
                <span>Facebook</span>
                <span className="px-1.5 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-[10px] font-semibold">
                  {fbConnections.length}
                </span>
              </button>
            )}

            {hasInstagramTab && (
              <button
                type="button"
                onClick={() => {
                  setDiscovered(null);
                  setDiscoveredPlatform(null);
                  onChangeSubTab("instagram");
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  effectiveSubTab === "instagram"
                    ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                    : "text-stone-600 hover:text-[#141210]"
                }`}
              >
                <span>Instagram</span>
                <span className="px-1.5 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-[10px] font-semibold">
                  {igConnections.length}
                </span>
              </button>
            )}
          </div>

          {!metaConnected ? (
            <span className="text-[11px] text-stone-400">
              Connect your Meta account to unlock connected Facebook &amp; Instagram dashboards.
            </span>
          ) : !hasFacebookTab && !hasInstagramTab ? (
            <span className="text-[11px] text-stone-400">
              Sync a Facebook Page or Instagram Business account below to unlock its tab.
            </span>
          ) : null}
        </div>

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

        {successMsg && (
          <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </span>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* ============================================================
          TAB 1: META OVERVIEW & PER-WORKSPACE SETUP
         ============================================================ */}
      {effectiveSubTab === "meta" && (
        <div className="space-y-6">
          {/* Connected Meta User Profile Card */}
          {metaConnected && status?.metaAccount && (
            <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0081FB] to-[#0064E0] text-white font-bold text-base flex items-center justify-center shrink-0">
                    {status.metaAccount.metaUserName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-[#141210]">
                        {status.metaAccount.metaUserName}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                        {status.metaAccount.status}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Meta User ID: {status.metaAccount.metaUserId} · App ID:{" "}
                      {status.maskedAppId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAdsSetupPanel((v) => !v)}
                    className={
                      !status.metaAccount.grantedScopes.includes("ads_read")
                        ? "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm hover:from-[#C2410C] hover:to-[#EA580C] transition-colors cursor-pointer"
                        : "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-[#EA580C] text-xs font-semibold hover:bg-orange-50 transition-colors cursor-pointer"
                    }
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {showAdsSetupPanel
                        ? "Close Ads Setup"
                        : !status.metaAccount.grantedScopes.includes("ads_read")
                        ? "Enable Paid Ads & Leads"
                        : "Ads API Setup"}
                    </span>
                  </button>

                  <a
                    href="/api/integrations/meta/connect?switch=1"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-[#141210] hover:border-[#EA580C] hover:text-[#EA580C] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Switch Account</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setShowSetupForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBF7] border border-orange-200 text-xs font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>{showSetupForm ? "Hide Settings" : "App Settings"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={disconnectingMeta}
                    onClick={() => setConfirmDisconnectMeta(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-xs font-medium text-red-600 hover:border-red-300 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>

              {showAdsSetupPanel && (
                <form
                  onSubmit={handleSaveAdsToken}
                  className="rounded-2xl bg-[#FFFBF7] border border-orange-200 p-4 space-y-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#141210]">
                      Connect Meta Marketing API (Paid Ads &amp; Leads)
                    </p>
                    <p className="text-stone-600">
                      To sync live Ad Spend &amp; Meta Instant Lead Forms, either paste a{" "}
                      <strong>System User / Graph API Explorer Token</strong> with{" "}
                      <code>ads_read</code>, <code>ads_management</code>,{" "}
                      <code>business_management</code> below, OR enable{" "}
                      <strong>Marketing API</strong> on your Meta App and click <strong>Try OAuth</strong>.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1.5">
                      <a
                        href="https://business.facebook.com/settings/ad-accounts"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50"
                      >
                        <span>1. Ad Accounts</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href="https://developers.facebook.com/apps"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50"
                      >
                        <span>2. Meta Apps (Marketing API)</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href="https://developers.facebook.com/tools/explorer/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50"
                      >
                        <span>3. Graph API Explorer (Get Token)</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      value={adsTokenInput}
                      onChange={(e) => setAdsTokenInput(e.target.value)}
                      placeholder="Paste Meta Marketing API Access Token..."
                      className="flex-1 rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                    />
                    <button
                      type="submit"
                      disabled={savingAdsToken || !adsTokenInput.trim()}
                      className="px-4 py-2 rounded-xl bg-[#EA580C] text-white font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {savingAdsToken ? "Verifying..." : "Verify & Save Token"}
                    </button>
                    <a
                      href="/api/integrations/meta/connect?ads=1"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] shrink-0"
                    >
                      <span>Try OAuth</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </form>
              )}

              {confirmDisconnectMeta && (
                <div className="rounded-2xl bg-red-50/80 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-red-900 space-y-0.5">
                    <p className="font-semibold">
                      Disconnect {status.metaAccount.metaUserName}?
                    </p>
                    <p className="text-red-700">
                      This will revoke Meta access tokens and completely clear
                      your Meta App ID, App Secret, Configuration ID, connected
                      Facebook Pages, and Instagram accounts from this workspace
                      so you can start fresh with any Meta account.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={disconnectingMeta}
                      onClick={() => setConfirmDisconnectMeta(false)}
                      className="px-3.5 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-medium text-stone-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={disconnectingMeta}
                      onClick={handleDisconnectMeta}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {disconnectingMeta && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>Confirm Disconnect</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    hasFacebookTab
                      ? onChangeSubTab("fb")
                      : handleDiscoverAccounts("facebook")
                  }
                  className="text-left rounded-xl bg-[#FFFBF7] border border-orange-100 hover:border-[#EA580C]/60 p-4 transition-all cursor-pointer"
                >
                  <span className="text-stone-500 block mb-1">
                    Facebook Pages
                  </span>
                  <strong className="text-sm text-[#141210] flex items-center justify-between">
                    <span>
                      {fbConnections.length > 0
                        ? `${fbConnections.length} Connected`
                        : "Connect Facebook Page"}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#EA580C]" />
                  </strong>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    hasInstagramTab
                      ? onChangeSubTab("instagram")
                      : handleDiscoverAccounts("instagram")
                  }
                  className="text-left rounded-xl bg-[#FFFBF7] border border-orange-100 hover:border-[#EA580C]/60 p-4 transition-all cursor-pointer"
                >
                  <span className="text-stone-500 block mb-1">
                    Instagram Business
                  </span>
                  <strong className="text-sm text-[#141210] flex items-center justify-between">
                    <span>
                      {igConnections.length > 0
                        ? `${igConnections.length} Connected`
                        : "Connect Instagram Account"}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#EA580C]" />
                  </strong>
                </button>

                <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
                  <span className="text-stone-500 block mb-1">
                    Granted Scopes
                  </span>
                  <strong className="text-xs text-[#EA580C] break-words">
                    {status.metaAccount.grantedScopes.length > 0
                      ? status.metaAccount.grantedScopes.join(", ")
                      : "OAuth Authorized"}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Meta Setup Card (Company-Independent Per-Workspace Meta App Configuration) */}
          {isSetupVisible && (
            <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-orange-100">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Meta App Setup</span>
                  </span>
                  <h2 className="text-lg font-semibold text-[#141210] mt-0.5">
                    Configure Meta App
                  </h2>
                  <p className="text-xs text-stone-500 mt-1 max-w-2xl">
                    Connect your company&apos;s Meta App to authorize Facebook
                    Pages and Instagram Business accounts. All credentials are
                    encrypted server-side and isolated per workspace.
                  </p>
                </div>
                {status?.appConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      setSetupFieldErrors({});
                      setShowSetupForm(false);
                    }}
                    className="text-xs font-medium text-stone-500 hover:text-[#141210] cursor-pointer self-start"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {/* Step 1: OAuth Redirect URI Helper */}
              {activeRedirectUri && (
                <div className="rounded-2xl bg-[#FFF9F4] border border-orange-200/80 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EA580C] text-white text-[11px] font-bold shrink-0">
                      1
                    </span>
                    <span className="font-semibold text-[#141210]">
                      Add this Valid OAuth Redirect URI in Meta for Developers
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 pl-7">
                    Open your Meta App Dashboard →{" "}
                    <strong>Facebook Login for Business → Settings</strong> (or{" "}
                    <strong>Facebook Login → Settings</strong>) and paste this
                    Redirect URI:
                  </p>
                  <div className="pl-7">
                    <div className="flex items-center justify-between gap-2 bg-white border border-orange-200/80 rounded-lg px-3 py-2 font-mono text-[11px] text-[#141210]">
                      <span className="truncate">{activeRedirectUri}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyRedirect(activeRedirectUri)}
                        className="inline-flex items-center gap-1 text-[#EA580C] font-sans font-semibold shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedUri ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <form noValidate autoComplete="off" onSubmit={handleSaveAppSetup} className="space-y-5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EA580C] text-white text-[11px] font-bold shrink-0">
                    2
                  </span>
                  <span className="font-semibold text-[#141210]">
                    Enter Your Meta App Credentials (App Settings → Basic)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="meta-app-id"
                      className="block text-xs font-semibold text-[#141210] mb-1.5"
                    >
                      Meta App ID{" "}
                      {!status?.appConfigured ? (
                        <span className="text-[#EA580C]">*</span>
                      ) : (
                        <span className="font-normal text-stone-400">
                          (leave blank to keep {status.maskedAppId})
                        </span>
                      )}
                    </label>
                    <input
                      id="meta-app-id"
                      name="meta-app-id-nofill"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      value={appIdInput}
                      onChange={(e) => {
                        setAppIdInput(e.target.value);
                        if (setupFieldErrors.appId) {
                          setSetupFieldErrors((prev) => ({
                            ...prev,
                            appId: undefined,
                          }));
                        }
                      }}
                      placeholder={
                        status?.maskedAppId || "Enter your numeric Meta App ID"
                      }
                      className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all ${
                        setupFieldErrors.appId
                          ? "border-red-400 focus:border-red-500 bg-red-50/30"
                          : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
                      }`}
                    />
                    {setupFieldErrors.appId && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {setupFieldErrors.appId}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="meta-app-secret"
                      className="block text-xs font-semibold text-[#141210] mb-1.5"
                    >
                      Meta App Secret{" "}
                      {!status?.appConfigured ? (
                        <span className="text-[#EA580C]">*</span>
                      ) : (
                        <span className="font-normal text-stone-400">
                          (leave blank to keep existing)
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <input
                        id="meta-app-secret"
                        name="meta-app-secret-nofill"
                        type="text"
                        autoComplete="off"
                        data-lpignore="true"
                        data-form-type="other"
                        style={
                          showSecret
                            ? undefined
                            : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                        }
                        value={appSecretInput}
                        onChange={(e) => {
                          setAppSecretInput(e.target.value);
                          if (setupFieldErrors.appSecret) {
                            setSetupFieldErrors((prev) => ({
                              ...prev,
                              appSecret: undefined,
                            }));
                          }
                        }}
                        placeholder="Enter your Meta App Secret"
                        className={`w-full rounded-xl bg-[#FFFBF7] border pl-4 pr-10 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all ${
                          setupFieldErrors.appSecret
                            ? "border-red-400 focus:border-red-500 bg-red-50/30"
                            : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret((v) => !v)}
                        aria-label={showSecret ? "Hide secret" : "Show secret"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#EA580C] cursor-pointer"
                      >
                        {showSecret ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {setupFieldErrors.appSecret && (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {setupFieldErrors.appSecret}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="fb-config-id"
                      className="block text-xs font-semibold text-[#141210] mb-1.5"
                    >
                      Facebook Login Configuration ID (<code>config_id</code>){" "}
                      <span className="font-normal text-stone-400">(Optional)</span>
                    </label>
                    <input
                      id="fb-config-id"
                      name="fb-config-id-nofill"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      value={fbConfigIdInput}
                      onChange={(e) => {
                        setFbConfigIdInput(e.target.value);
                        if (setupFieldErrors.configId) {
                          setSetupFieldErrors((prev) => ({
                            ...prev,
                            configId: undefined,
                          }));
                        }
                      }}
                      placeholder="Optional numeric Configuration ID"
                      className={`w-full rounded-xl bg-[#FFFBF7] border px-3.5 py-2.5 text-xs text-[#141210] placeholder:text-stone-400 outline-none ${
                        setupFieldErrors.configId
                          ? "border-red-400 focus:border-red-500 bg-red-50/30"
                          : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
                      }`}
                    />
                    {setupFieldErrors.configId ? (
                      <p className="text-[11px] font-medium text-red-600 mt-1">
                        {setupFieldErrors.configId}
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-400 mt-1">
                        If Meta shows <code>Invalid Scopes: pages_manage_posts</code>,
                        create a Configuration under{" "}
                        <strong>Facebook Login for Business → Configurations</strong>{" "}
                        and paste its numeric ID here.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="ig-login-flow"
                      className="block text-xs font-semibold text-[#141210] mb-1.5"
                    >
                      Instagram Integration Mode
                    </label>
                    <select
                      id="ig-login-flow"
                      value={igLoginFlow}
                      onChange={(e) =>
                        setIgLoginFlow(
                          e.target.value as
                            | "facebook_login"
                            | "instagram_login"
                            | "unified_login"
                        )
                      }
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] focus:bg-white px-3.5 py-2.5 text-xs font-medium text-[#141210] outline-none"
                    >
                      <option value="facebook_login">
                        Facebook Login (Page-Linked IG)
                      </option>
                      <option value="unified_login">
                        Meta Unified Login
                      </option>
                      <option value="instagram_login">
                        Instagram Business Login (Direct)
                      </option>
                    </select>
                  </div>
                </div>

                {igLoginFlow === "instagram_login" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="ig-app-id"
                        className="block text-xs font-semibold text-[#141210] mb-1.5"
                      >
                        Instagram App ID (Optional)
                      </label>
                      <input
                        id="ig-app-id"
                        name="ig-app-id-nofill"
                        type="text"
                        autoComplete="off"
                        data-lpignore="true"
                        data-form-type="other"
                        value={igAppIdInput}
                        onChange={(e) => setIgAppIdInput(e.target.value)}
                        placeholder={
                          status?.maskedIgAppId || "Defaults to Meta App ID"
                        }
                        className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] px-3.5 py-2.5 text-xs text-[#141210] outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ig-app-secret"
                        className="block text-xs font-semibold text-[#141210] mb-1.5"
                      >
                        Instagram App Secret (Optional)
                      </label>
                      <input
                        id="ig-app-secret"
                        name="ig-app-secret-nofill"
                        type="text"
                        autoComplete="off"
                        data-lpignore="true"
                        data-form-type="other"
                        style={
                          { WebkitTextSecurity: "disc" } as React.CSSProperties
                        }
                        value={igAppSecretInput}
                        onChange={(e) => setIgAppSecretInput(e.target.value)}
                        placeholder="Defaults to Meta App Secret"
                        className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] px-3.5 py-2.5 text-xs text-[#141210] outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Compact Help Note: Where can I find these details? */}
                <details className="group rounded-xl bg-[#FFFBF7] border border-orange-200/70 px-4 py-3 text-xs">
                  <summary className="flex items-center justify-between gap-2 list-none cursor-pointer select-none">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#141210] group-open:text-[#EA580C] transition-colors">
                      <HelpCircle className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                      <span>Where can I find these details?</span>
                    </span>
                    <span className="inline-flex items-center gap-3 text-[11px]">
                      <a
                        href="https://developers.facebook.com/apps/"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-semibold text-[#EA580C] hover:underline"
                      >
                        <span>Meta for Developers</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <ChevronDown className="w-3.5 h-3.5 text-stone-400 transition-transform group-open:rotate-180" />
                    </span>
                  </summary>

                  <ol className="mt-3 pt-3 border-t border-orange-100 space-y-2 text-[11px] text-stone-600 list-decimal pl-4 leading-relaxed">
                    <li>
                      Open{" "}
                      <a
                        href="https://developers.facebook.com/apps/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#EA580C] hover:underline"
                      >
                        Meta for Developers → My Apps
                      </a>{" "}
                      and select your App (or create a new Business App).
                    </li>
                    <li>
                      <strong className="text-[#141210]">
                        Meta App ID &amp; App Secret:
                      </strong>{" "}
                      Go to <strong>App Settings → Basic</strong>, copy the{" "}
                      <strong>App ID</strong>, click <strong>Show</strong> next
                      to <strong>App Secret</strong>, and paste both above.
                    </li>
                    <li>
                      <strong className="text-[#141210]">
                        Facebook Login Configuration ID (<code>config_id</code>
                        ):
                      </strong>{" "}
                      Under{" "}
                      <strong>
                        Facebook Login for Business → Configurations
                      </strong>
                      , copy your active Configuration&apos;s numeric ID (if
                      enabled) and paste it into the optional field above.
                    </li>
                  </ol>
                </details>

                <div className="pt-2 space-y-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EA580C] text-white text-[11px] font-bold shrink-0">
                      3
                    </span>
                    <span className="font-semibold text-[#141210]">
                      Save Configuration &amp; Authorize Meta Account
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={savingSetup}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
                    >
                      {savingSetup && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>
                        {status?.appConfigured
                          ? "Save App Settings"
                          : "Save & Continue"}
                      </span>
                    </button>

                    {status?.appConfigured && !metaConnected && (
                      <button
                        type="button"
                        disabled={resettingSetup}
                        onClick={handleResetAppSetup}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 text-xs font-medium text-red-600 hover:border-red-300 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {resettingSetup ? "Removing..." : "Remove App Credentials"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* Ready-to-Connect Prompt when App is Configured and Meta Account is Disconnected */}
          {status?.appConfigured && !metaConnected && !showSetupForm && (
            <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-orange-100">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Meta App Configured ({status.maskedAppId})</span>
                  </span>
                  <h2 className="text-lg font-semibold text-[#141210]">
                    Connect your Meta account
                  </h2>
                  <p className="text-xs text-stone-500 max-w-xl">
                    Sign in via Meta OAuth to link your Facebook Pages and
                    Instagram Business accounts to this workspace.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSetupForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBF7] border border-orange-200 text-xs font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer shrink-0"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>App Settings</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="/api/integrations/meta/connect"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-all"
                >
                  <span>Connect Meta Account</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <a
                  href="/api/integrations/meta/connect?switch=1"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Use Different Account</span>
                </a>
              </div>
            </div>
          )}
          {metaConnected && (discoveringPlatform !== null || discovered !== null) && (
            <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-4">
              {discoveringPlatform !== null ? (
                <div className="flex items-center gap-2.5 text-xs text-stone-600">
                  <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin shrink-0" />
                  <span>
                    Checking Meta for authorized{" "}
                    {discoveringPlatform === "facebook"
                      ? "Facebook Pages"
                      : "Instagram Business accounts"}
                    ...
                  </span>
                </div>
              ) : (
                discovered !== null &&
                discoveredPlatform !== null && (() => {
                  const targetPlatform = discoveredPlatform;
                  const unconnected = discovered.filter((d) => !d.connected);
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-[#141210]">
                          Available{" "}
                          {targetPlatform === "facebook"
                            ? "Facebook Pages"
                            : "Instagram Business Accounts"}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setDiscovered(null);
                            setDiscoveredPlatform(null);
                          }}
                          className="text-xs text-stone-500 hover:text-[#141210] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>

                      {discovered.length === 0 ? (
                        <p className="text-xs text-stone-600">
                          No{" "}
                          {targetPlatform === "facebook"
                            ? "Facebook Pages"
                            : "Instagram Business accounts"}{" "}
                          were returned for this Meta connection. Click{" "}
                          <strong>Switch Account</strong> above to update asset
                          selections in Meta OAuth.
                        </p>
                      ) : unconnected.length === 0 ? (
                        <div className="flex items-center gap-2 text-xs text-emerald-800">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            All authorized{" "}
                            {targetPlatform === "facebook"
                              ? "Facebook Pages"
                              : "Instagram accounts"}{" "}
                            are already connected.
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {unconnected.map((item) => {
                              const isChecked = selectedDiscoverIds.includes(
                                item.externalAccountId
                              );
                              return (
                                <button
                                  key={item.externalAccountId}
                                  type="button"
                                  onClick={() =>
                                    setSelectedDiscoverIds((prev) =>
                                      prev.includes(item.externalAccountId)
                                        ? prev.filter(
                                            (id) =>
                                              id !== item.externalAccountId
                                          )
                                        : [...prev, item.externalAccountId]
                                    )
                                  }
                                  className={`text-left rounded-xl p-3.5 border flex items-center justify-between gap-3 cursor-pointer ${
                                    isChecked
                                      ? "bg-white border-[#EA580C] shadow-xs"
                                      : "bg-[#FFFBF7] border-orange-200/70"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className="block text-xs font-semibold text-[#141210] truncate">
                                      {item.accountName}
                                    </span>
                                    <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                                      {item.username
                                        ? `@${item.username} · `
                                        : ""}
                                      ID: {item.externalAccountId}
                                    </div>
                                  </div>
                                  <span
                                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                      isChecked
                                        ? "bg-[#EA580C] border-[#EA580C] text-white"
                                        : "bg-white border-stone-300"
                                    }`}
                                  >
                                    {isChecked && (
                                      <Check className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            disabled={
                              connectingAccounts ||
                              selectedDiscoverIds.length === 0
                            }
                            onClick={() =>
                              handleConnectDiscovered(targetPlatform)
                            }
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {connectingAccounts && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <span>Connect Selected</span>
                          </button>
                        </>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          )}

          {metaConnected && igSelectionId && (
            <div className="rounded-[24px] bg-white border border-orange-300/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#141210]">
                  Select Instagram Business Account(s)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIgSelectionId(null);
                    setIgCandidates([]);
                    router.replace("/dashboard?tab=meta");
                  }}
                  className="text-xs text-stone-500 hover:text-[#141210] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {igCandidates.map((cand) => {
                  const checked = igSelectedIds.includes(
                    cand.externalAccountId
                  );
                  return (
                    <button
                      key={cand.externalAccountId}
                      type="button"
                      onClick={() =>
                        setIgSelectedIds((prev) =>
                          prev.includes(cand.externalAccountId)
                            ? prev.filter((x) => x !== cand.externalAccountId)
                            : [...prev, cand.externalAccountId]
                        )
                      }
                      className={`text-left rounded-xl p-3.5 border flex items-center justify-between gap-3 cursor-pointer ${
                        checked
                          ? "bg-white border-[#EA580C]"
                          : "bg-[#FFFBF7] border-orange-200/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141210] truncate">
                          {cand.accountName}
                        </div>
                        <div className="text-[11px] text-stone-500 truncate">
                          {cand.username ? `@${cand.username} · ` : ""}
                          ID: {cand.externalAccountId}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          checked
                            ? "bg-[#EA580C] border-[#EA580C] text-white"
                            : "bg-white border-stone-300"
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={savingIgSelection || igSelectedIds.length === 0}
                onClick={handleCommitDirectIgSelection}
                className="px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingIgSelection
                  ? "Saving..."
                  : "Connect Selected Instagram Accounts"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 2 & 3: DYNAMIC FACEBOOK & INSTAGRAM MANAGEMENT DASHBOARDS
          (Visible ONLY when that specific platform has connected accounts)
         ============================================================ */}
      {hasFacebookTab && effectiveSubTab === "fb" && (
        <MetaPlatformDashboard
          platform="facebook"
          connections={fbConnections}
          onVerifyConnection={handleVerifyConnection}
          onDisconnectConnection={handleDisconnectAccount}
          busyConnectionId={busyId}
          onRefreshConnections={refreshAll}
        />
      )}

      {hasInstagramTab && effectiveSubTab === "instagram" && (
        <MetaPlatformDashboard
          platform="instagram"
          connections={igConnections}
          onVerifyConnection={handleVerifyConnection}
          onDisconnectConnection={handleDisconnectAccount}
          busyConnectionId={busyId}
          onRefreshConnections={refreshAll}
        />
      )}
    </div>
  );
}

