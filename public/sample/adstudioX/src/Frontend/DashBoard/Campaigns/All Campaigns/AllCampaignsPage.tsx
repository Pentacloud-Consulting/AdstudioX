"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  Megaphone,
  MessageSquareHeart,
  MoreVertical,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Rocket,
  Trash2,
  Users,
} from "lucide-react";
import EditCampaignModal from "./EditCampaignModal";
import PaidAdSetupModal, {
  type PaidSetupCampaignItem,
} from "./PaidAdSetupModal";
import { CampaignAnalysisPage } from "../Campaign Analysis";
import { CampaignSentimentsPage } from "../Campaign Sentiments";
import { PaidLeadsPage } from "../Paid Leads";
import ChannelTabBar, {
  type ActiveChannelFilter,
  type ChannelConnectionFlags,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";

interface ConnectedTarget {
  id: string;
  platform: "facebook" | "instagram" | "linkedin";
  name: string;
  subtitle?: string;
}

interface AdAccountSummary {
  id: string;
  name: string;
  currency: string;
}

interface CampaignItem extends PaidSetupCampaignItem {
  campaignType: "organic" | "paid";
  status: "active" | "inactive" | "scheduled" | "completed";
  startDate: string;
  endDate: string;
  targetAccountName?: string;
}

interface AllCampaignsPageProps {
  connected?: ChannelConnectionFlags;
  onOpenIntegration?: (channel: "fb" | "instagram" | "linkedin") => void;
  onOpenStorage?: () => void;
}

type CampaignsSubView =
  | { mode: "list" }
  | { mode: "analysis"; campaignId: string }
  | { mode: "sentiments" }
  | { mode: "leads"; campaignId?: string };

export default function AllCampaignsPage({
  connected,
  onOpenIntegration,
  onOpenStorage,
}: AllCampaignsPageProps) {
  const [subView, setSubView] = useState<CampaignsSubView>({ mode: "list" });
  const [channel, setChannel] = useState<ActiveChannelFilter>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive" | "scheduled" | "completed"
  >("all");
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [storageConnected, setStorageConnected] = useState(true);
  const [targets, setTargets] = useState<ConnectedTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<CampaignItem | null>(
    null
  );
  const [paidSetupCampaign, setPaidSetupCampaign] =
    useState<CampaignItem | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [metaAdAccounts, setMetaAdAccounts] = useState<AdAccountSummary[]>([]);
  const [linkedInAdAccounts, setLinkedInAdAccounts] = useState<
    AdAccountSummary[]
  >([]);
  const [hasMetaAdsRead, setHasMetaAdsRead] = useState(false);

  const [name, setName] = useState("");
  const [objective, setObjective] = useState("Brand Awareness & Engagement");
  const [campaignType, setCampaignType] = useState<"organic" | "paid">("organic");
  const [formChannel, setFormChannel] = useState<
    "facebook" | "instagram" | "linkedin"
  >("facebook");
  const [targetId, setTargetId] = useState("");
  const [adAccountId, setAdAccountId] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [budget, setBudget] = useState("0");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10)
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ channel, status: statusFilter });
      const res = await fetch(`/api/campaigns?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        storageConnected?: boolean;
        campaigns?: CampaignItem[];
        connectedTargets?: ConnectedTarget[];
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load campaigns.");
      }
      setStorageConnected(data.storageConnected !== false);
      setCampaigns(data.campaigns ?? []);
      setTargets(data.connectedTargets ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load campaigns.");
    } finally {
      setLoading(false);
    }
  }, [channel, statusFilter]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ channel, status: statusFilter });
    fetch(`/api/campaigns?${qs.toString()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then(
        (data: {
          ok?: boolean;
          error?: string;
          storageConnected?: boolean;
          campaigns?: CampaignItem[];
          connectedTargets?: ConnectedTarget[];
        }) => {
          if (!active) return;
          if (!data.ok) {
            setErrorMsg(data.error || "Failed to load campaigns.");
            return;
          }
          setErrorMsg(null);
          setStorageConnected(data.storageConnected !== false);
          setCampaigns(data.campaigns ?? []);
          setTargets(data.connectedTargets ?? []);
        }
      )
      .catch(() => {
        if (active) setErrorMsg("Failed to load campaigns.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch("/api/campaigns/paid/accounts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (json: {
          data?: {
            meta?: { hasAdsRead?: boolean; accounts?: AdAccountSummary[] };
            linkedin?: { accounts?: AdAccountSummary[] };
          };
        } | null) => {
          if (!active || !json?.data) return;
          setHasMetaAdsRead(Boolean(json.data.meta?.hasAdsRead));
          setMetaAdAccounts(json.data.meta?.accounts ?? []);
          setLinkedInAdAccounts(json.data.linkedin?.accounts ?? []);
        }
      )
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [channel, statusFilter]);

  const channelTargets = targets.filter((t) => t.platform === formChannel);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const selectedTarget = channelTargets.find((t) => t.id === targetId);
      const activeAdAccList =
        formChannel === "linkedin" ? linkedInAdAccounts : metaAdAccounts;
      const selectedAdAcc = activeAdAccList.find((a) => a.id === adAccountId);
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          objective,
          campaignType,
          channel: formChannel,
          status: "active",
          budget: campaignType === "paid" ? Number(budget) || 0 : 0,
          currency:
            campaignType === "paid"
              ? selectedAdAcc?.currency || currency || "USD"
              : "USD",
          startDate,
          endDate,
          targetAccountId: selectedTarget?.id,
          targetAccountName: selectedTarget?.name,
          ...(campaignType === "paid" && selectedAdAcc
            ? {
                adAccountId: selectedAdAcc.id,
                adAccountName: selectedAdAcc.name,
              }
            : {}),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not create campaign.");
      }
      setName("");
      setShowCreate(false);
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not create campaign."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (item: CampaignItem) => {
    const nextStatus = item.status === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch {
      // keep UI responsive
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/campaigns?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await loadData();
      }
    } catch {
      // keep UI responsive
    }
  };

  if (subView.mode === "analysis") {
    return (
      <CampaignAnalysisPage
        campaignId={subView.campaignId}
        onBack={() => setSubView({ mode: "list" })}
        onOpenIntegration={onOpenIntegration}
        onOpenStorage={onOpenStorage}
      />
    );
  }

  if (subView.mode === "sentiments") {
    return (
      <CampaignSentimentsPage
        onBack={() => setSubView({ mode: "list" })}
        onSelectCampaign={(id) =>
          setSubView({ mode: "analysis", campaignId: id })
        }
      />
    );
  }

  if (subView.mode === "leads") {
    const firstIg = targets.find((t) => t.platform === "instagram");
    return (
      <PaidLeadsPage
        initialCampaignId={subView.campaignId || ""}
        fbPageIds={targets
          .filter((t) => t.platform === "facebook")
          .map((t) => ({ id: t.id, name: t.name }))}
        igAccountName={firstIg?.subtitle || firstIg?.name}
        onBack={() => setSubView({ mode: "list" })}
      />
    );
  }

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-orange-100">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C] mb-2">
            <Megaphone className="w-3 h-3" />
            Campaigns Manager
          </span>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#141210]">
            All Campaigns
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Create and manage Organic &amp; Paid campaigns wired to your connected Meta and LinkedIn accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubView({ mode: "leads" })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#EA580C]" />
            <span>Paid Leads</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView({ mode: "sentiments" })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] cursor-pointer"
          >
            <MessageSquareHeart className="w-4 h-4 text-[#EA580C]" />
            <span>Sentiments</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreate ? "Close Form" : "New Campaign"}</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChannelTabBar
          value={channel}
          onChange={setChannel}
          connected={connected}
        />

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(["all", "active", "inactive", "scheduled", "completed"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl border font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? "bg-[#EA580C] text-white border-[#EA580C]"
                    : "bg-[#FFFBF7] text-stone-600 border-orange-200 hover:border-orange-300"
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      {!loading && !storageConnected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>
            MongoDB Storage is disconnected. Connect your MongoDB database under{" "}
            <strong>Storage → MongoDB</strong> to view or save Campaigns. (Meta &amp; LinkedIn integrations remain connected.)
          </span>
          {onOpenStorage && (
            <button
              type="button"
              onClick={onOpenStorage}
              className="px-3 py-1 rounded-lg bg-white border border-amber-300 font-semibold text-[#EA580C] hover:border-[#EA580C] cursor-pointer"
            >
              Open Storage
            </button>
          )}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Campaign Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Product Launch"
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Campaign Type
              </label>
              <select
                value={campaignType}
                onChange={(e) =>
                  setCampaignType(e.target.value as "organic" | "paid")
                }
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              >
                <option value="organic">Organic Social Campaign</option>
                <option value="paid">Paid Ad Campaign</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Channel
              </label>
              <select
                value={formChannel}
                onChange={(e) => {
                  setFormChannel(
                    e.target.value as "facebook" | "instagram" | "linkedin"
                  );
                  setTargetId("");
                }}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              >
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="linkedin">LinkedIn</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Connected Account / Page
              </label>
              {channelTargets.length > 0 ? (
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                >
                  <option value="">Select connected account...</option>
                  {channelTargets.map((t) => (
                    <option key={`${t.platform}-${t.id}`} value={t.id}>
                      {t.name} {t.subtitle ? `(${t.subtitle})` : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onOpenIntegration?.(
                      formChannel === "facebook" ? "fb" : formChannel
                    )
                  }
                  className="w-full text-left rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
                >
                  No {formChannel} account connected — Connect now →
                </button>
              )}
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#141210] mb-1">
                Objective
              </label>
              <input
                type="text"
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            {campaignType === "paid" && (
              <>
                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Budget &amp; Currency
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="rounded-xl bg-white border border-orange-200 px-2.5 py-2 text-xs font-semibold outline-none focus:border-[#EA580C]"
                    >
                      <option value="USD">USD</option>
                      <option value="INR">INR</option>
                      <option value="AED">AED</option>
                      <option value="EUR">EUR</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Ad Account (for Spend &amp; Leads)
                  </label>
                  {(formChannel === "linkedin"
                    ? linkedInAdAccounts
                    : metaAdAccounts
                  ).length > 0 ? (
                    <select
                      value={adAccountId}
                      onChange={(e) => setAdAccountId(e.target.value)}
                      className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                    >
                      <option value="">Select Ad Account...</option>
                      {(formChannel === "linkedin"
                        ? linkedInAdAccounts
                        : metaAdAccounts
                      ).map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.currency})
                        </option>
                      ))}
                    </select>
                  ) : formChannel !== "linkedin" && !hasMetaAdsRead ? (
                    <button
                      type="button"
                      onClick={() => onOpenIntegration?.("fb")}
                      className="w-full text-left rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
                    >
                      Optional: Add Meta Marketing Token →
                    </button>
                  ) : (
                    <span className="block rounded-xl bg-white border border-orange-100 px-3 py-2 text-xs text-stone-500">
                      No Ad Accounts synced yet.
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-orange-200 text-xs font-semibold text-stone-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Campaign
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          Loading campaigns...
        </div>
      ) : campaigns.length === 0 ? (
        <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[#141210]">
            No campaigns yet
          </p>
          <p className="text-xs text-stone-500">
            Click &ldquo;New Campaign&rdquo; to create an Organic or Paid campaign connected to your Facebook, Instagram, or LinkedIn accounts.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {campaigns.map((camp) => (
            <article
              key={camp.id}
              className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#141210]">
                    {camp.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-[11px] font-semibold capitalize text-[#EA580C]">
                    {camp.placementTarget === "both" ? "FB + IG" : camp.channel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[11px] font-medium capitalize text-stone-600">
                    {camp.campaignType}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      camp.status === "active"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-stone-100 text-stone-600 border border-stone-200"
                    }`}
                  >
                    {camp.status}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  {camp.objective} · {camp.startDate} → {camp.endDate}
                  {camp.targetAccountName ? ` · Account: ${camp.targetAccountName}` : ""}
                  {camp.campaignType === "paid" ? ` · Budget: ${camp.currency} ${camp.budget}` : ""}
                </p>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-label={`Actions for ${camp.name}`}
                  aria-haspopup="menu"
                  aria-expanded={openMenuId === camp.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuId((prev) =>
                      prev === camp.id ? null : camp.id
                    );
                  }}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-orange-200 text-stone-600 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer transition-colors"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {openMenuId === camp.id && (
                  <>
                    <div
                      aria-hidden="true"
                      onClick={() => setOpenMenuId(null)}
                      className="fixed inset-0 z-20"
                    />
                    <div
                      role="menu"
                      aria-label={`${camp.name} actions`}
                      className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white border border-orange-200 shadow-xl py-1.5 z-30 text-xs"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          setSubView({ mode: "analysis", campaignId: camp.id });
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold text-[#EA580C] hover:bg-[#FFF9F4] cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>Analysis</span>
                      </button>

                      {camp.campaignType === "paid" && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            setSubView({ mode: "leads", campaignId: camp.id });
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold text-[#141210] hover:bg-[#FFF9F4] cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5 text-[#EA580C]" />
                          <span>Paid Leads</span>
                        </button>
                      )}

                      {camp.campaignType === "paid" &&
                        camp.channel !== "linkedin" && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setPaidSetupCampaign(camp);
                            }}
                            className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold text-[#141210] hover:bg-[#FFF9F4] cursor-pointer"
                          >
                            <Rocket className="w-3.5 h-3.5 text-[#EA580C]" />
                            <span>
                              {camp.remoteCampaignId ? "Ad Linked" : "Ad Setup"}
                            </span>
                          </button>
                        )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          setEditingCampaign(camp);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-medium text-[#141210] hover:bg-[#FFF9F4] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          void handleToggleStatus(camp);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-medium text-[#141210] hover:bg-[#FFF9F4] cursor-pointer"
                      >
                        {camp.status === "active" ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>

                      <div className="my-1 border-t border-orange-100" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          void handleDelete(camp.id);
                        }}
                        className="w-full px-3.5 py-2 text-left flex items-center gap-2 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-stone-500">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        Connected social targets detected: {targets.length} ({targets.map((t) => t.platform).filter((v, i, a) => a.indexOf(v) === i).join(", ") || "none yet"}).
      </p>

      {editingCampaign && (
        <EditCampaignModal
          campaign={editingCampaign}
          targets={targets}
          onClose={() => setEditingCampaign(null)}
          onSaved={loadData}
        />
      )}

      {paidSetupCampaign && (
        <PaidAdSetupModal
          campaign={paidSetupCampaign}
          targets={targets}
          onClose={() => setPaidSetupCampaign(null)}
          onLaunched={loadData}
          onOpenLeadsPage={(cid) =>
            setSubView({ mode: "leads", campaignId: cid })
          }
        />
      )}
    </section>
  );
}

