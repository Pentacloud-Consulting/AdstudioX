"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Rocket,
  Save,
  X,
} from "lucide-react";

interface AdAccountOption {
  id: string;
  accountId: string;
  name: string;
  currency: string;
}

interface LeadFormOption {
  id: string;
  name: string;
  status: string;
  leadsCount: number | null;
}

interface LocalLeadFormOption {
  id: string;
  name: string;
  headline: string;
  leadsCount: number;
}

interface CreativeAssetOption {
  id: string;
  kind: "image" | "video" | "gif";
  originalName: string;
  previewUrl: string;
}

interface SocialTargetOption {
  id: string;
  platform: "facebook" | "instagram" | "linkedin";
  name: string;
  subtitle?: string;
}

export interface PaidSetupCampaignItem {
  id: string;
  name: string;
  objective: string;
  channel: "facebook" | "instagram" | "linkedin";
  budget: number;
  currency: string;
  targetAccountId?: string;
  adAccountId?: string;
  adAccountName?: string;
  leadFormId?: string;
  leadFormName?: string;
  mediaAssetId?: string;
  destinationUrl?: string;
  headline?: string;
  primaryText?: string;
  ctaType?: string;
  remoteCampaignId?: string;
  remoteAdId?: string;
  remoteStatus?: string;
}

interface PaidAdSetupModalProps {
  campaign: PaidSetupCampaignItem;
  targets: SocialTargetOption[];
  onClose: () => void;
  onLaunched: () => Promise<void> | void;
  onOpenLeadsPage?: (campaignId: string) => void;
}

export default function PaidAdSetupModal({
  campaign,
  targets,
  onClose,
  onLaunched,
  onOpenLeadsPage,
}: PaidAdSetupModalProps) {
  const fbPages = targets.filter((t) => t.platform === "facebook");
  const igAccounts = targets.filter((t) => t.platform === "instagram");

  const [loading, setLoading] = useState(true);
  const [hasAdsRead, setHasAdsRead] = useState(false);
  const [hasAdsManagement, setHasAdsManagement] = useState(false);
  const [adAccounts, setAdAccounts] = useState<AdAccountOption[]>([]);
  const [metaForms, setMetaForms] = useState<LeadFormOption[]>([]);
  const [localForms, setLocalForms] = useState<LocalLeadFormOption[]>([]);
  const [assets, setAssets] = useState<CreativeAssetOption[]>([]);

  const [adAccountId, setAdAccountId] = useState(campaign.adAccountId || "");
  const [pageId, setPageId] = useState(
    campaign.channel === "facebook" && campaign.targetAccountId
      ? campaign.targetAccountId
      : fbPages[0]?.id || ""
  );
  const [igId, setIgId] = useState(
    campaign.channel === "instagram"
      ? campaign.targetAccountId || igAccounts[0]?.id || ""
      : ""
  );
  const [adObjective, setAdObjective] = useState<
    "OUTCOME_LEADS" | "OUTCOME_TRAFFIC" | "OUTCOME_AWARENESS" | "OUTCOME_ENGAGEMENT"
  >("OUTCOME_LEADS");
  const [formSource, setFormSource] = useState<"adstudiox" | "meta_instant">(
    "adstudiox"
  );
  const [localFormId, setLocalFormId] = useState("");
  const [metaFormId, setMetaFormId] = useState(campaign.leadFormId || "");
  const [destinationUrl, setDestinationUrl] = useState(
    campaign.destinationUrl || ""
  );
  const [mediaAssetId, setMediaAssetId] = useState(campaign.mediaAssetId || "");
  const [headline, setHeadline] = useState(campaign.headline || campaign.name);
  const [primaryText, setPrimaryText] = useState(
    campaign.primaryText || campaign.objective
  );
  const [ctaType, setCtaType] = useState<
    "SIGN_UP" | "LEARN_MORE" | "GET_QUOTE" | "APPLY_NOW" | "CONTACT_US" | "SEND_MESSAGE"
  >((campaign.ctaType as "SIGN_UP") || "SIGN_UP");
  const [dailyBudget, setDailyBudget] = useState(
    String(campaign.budget > 0 ? campaign.budget : 500)
  );
  const [countryCode, setCountryCode] = useState("IN");
  const [activateImmediately, setActivateImmediately] = useState(false);

  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = pageId ? `?pageId=${encodeURIComponent(pageId)}` : "";
    Promise.all([
      fetch(`/api/campaigns/paid/accounts${qs}`, { cache: "no-store" }).then(
        (r) => r.json()
      ),
      fetch("/api/creative/assets", { cache: "no-store" }).then((r) => r.json()),
      fetch(
        `/api/campaigns/paid/forms?campaignId=${encodeURIComponent(campaign.id)}`,
        { cache: "no-store" }
      ).then((r) => r.json()),
    ])
      .then(([accountsJson, assetsJson, localFormsJson]) => {
        if (!active) return;
        const meta = accountsJson?.data?.meta;
        if (meta) {
          setHasAdsRead(Boolean(meta.hasAdsRead));
          setHasAdsManagement(Boolean(meta.hasAdsManagement));
          const list: AdAccountOption[] = Array.isArray(meta.accounts)
            ? meta.accounts
            : [];
          setAdAccounts(list);
          setAdAccountId((prev) => prev || list[0]?.id || "");
        }
        const mForms: LeadFormOption[] = Array.isArray(
          accountsJson?.data?.leadForms
        )
          ? accountsJson.data.leadForms
          : [];
        setMetaForms(mForms);
        if (Array.isArray(assetsJson?.assets)) {
          setAssets(assetsJson.assets);
        }
        const lForms: LocalLeadFormOption[] = Array.isArray(
          localFormsJson?.forms
        )
          ? localFormsJson.forms
          : [];
        setLocalForms(lForms);
        if (lForms[0]?.id) {
          setLocalFormId((prev) => prev || lForms[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pageId, campaign.id]);

  const resolvedDestinationUrl =
    formSource === "adstudiox" && localFormId
      ? `${typeof window !== "undefined" ? window.location.origin : ""}/lead-form/${localFormId}`
      : destinationUrl;

  const handleSaveInApp = async () => {
    setSavingDraft(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const selectedAcc = adAccounts.find((a) => a.id === adAccountId);
      const chosenLocalForm = localForms.find((f) => f.id === localFormId);
      const chosenMetaForm = metaForms.find((f) => f.id === metaFormId);

      const res = await fetch("/api/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: campaign.id,
          budget: Number(dailyBudget) || campaign.budget,
          currency: selectedAcc?.currency || campaign.currency || "USD",
          ...(selectedAcc
            ? { adAccountId: selectedAcc.id, adAccountName: selectedAcc.name }
            : {}),
          mediaAssetId: mediaAssetId || undefined,
          headline,
          primaryText,
          ctaType,
          leadFormId:
            formSource === "adstudiox"
              ? chosenLocalForm?.id
              : chosenMetaForm?.id,
          leadFormName:
            formSource === "adstudiox"
              ? chosenLocalForm?.name
              : chosenMetaForm?.name,
          destinationUrl: resolvedDestinationUrl || undefined,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not save Paid Ad setup.");
      }
      setSuccessMsg(
        "Paid Ad Creative, Budget & Lead Form saved inside adstudioX!"
      );
      await onLaunched();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save Paid Ad setup."
      );
    } finally {
      setSavingDraft(false);
    }
  };

  const handleLaunchMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const selectedAcc = adAccounts.find((a) => a.id === adAccountId);
      const chosenMetaForm = metaForms.find((f) => f.id === metaFormId);
      const chosenLocalForm = localForms.find((f) => f.id === localFormId);

      const effectiveObjective =
        adObjective === "OUTCOME_LEADS" && formSource === "adstudiox"
          ? "OUTCOME_TRAFFIC"
          : adObjective;

      const res = await fetch(
        `/api/campaigns/${encodeURIComponent(campaign.id)}/launch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adAccountId,
            adAccountName: selectedAcc?.name,
            pageId,
            instagramActorId: igId || undefined,
            dailyBudget: Number(dailyBudget) || 0,
            currency: selectedAcc?.currency || campaign.currency || "USD",
            adObjective: effectiveObjective,
            mediaAssetId,
            primaryText,
            headline,
            ctaType,
            leadFormId:
              formSource === "meta_instant" ? metaFormId || undefined : undefined,
            leadFormName:
              formSource === "meta_instant"
                ? chosenMetaForm?.name
                : chosenLocalForm?.name,
            destinationUrl: resolvedDestinationUrl || undefined,
            countryCode,
            activateImmediately,
          }),
        }
      );

      const json = (await res.json()) as {
        ok?: boolean;
        data?: { remoteCampaignId: string; remoteStatus: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(
          json.error?.message || "Could not launch Paid Ad on Meta Ads Manager."
        );
      }

      setSuccessMsg(
        `Created Meta Paid Ad (Campaign ID: ${json.data.remoteCampaignId}, Status: ${json.data.remoteStatus}).`
      );
      await onLaunched();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to launch Paid Ad."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paid-ad-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 backdrop-blur-xs p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] rounded-[24px] bg-white border border-orange-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-orange-100 shrink-0 bg-white">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#FFF9F4] border border-orange-200 text-[#EA580C] flex items-center justify-center shrink-0">
              <Rocket className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="paid-ad-setup-title"
                className="text-base font-semibold text-[#141210]"
              >
                Paid Ad Creative &amp; Lead Form Setup
              </h2>
              <p className="text-xs text-stone-500">
                Attach a Video/Image Creative, Daily Budget, and Hosted adstudioX Lead Form (or Meta Instant Form).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Paid Ad Setup"
            className="p-2 rounded-xl text-stone-500 hover:text-[#EA580C] hover:bg-orange-50 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center gap-2 py-8 text-xs text-stone-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            Loading Lead Forms, Creative Assets, and Meta Ad Accounts...
          </div>
        ) : (
          <form onSubmit={handleLaunchMeta} className="space-y-4 text-xs">
            {(!hasAdsRead || !hasAdsManagement) && (
              <div className="rounded-xl bg-[#FFFBF7] border border-orange-200 p-3.5 space-y-1.5 text-stone-700">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                  <span>
                    You can <strong>save &amp; test Hosted adstudioX Lead Forms right now</strong> without waiting on Meta Marketing API approval. When you&apos;re ready to push directly to Meta Ads Manager, add a Marketing API Token under{" "}
                    <strong>Social Integrations → Meta → Enable Paid Ads &amp; Leads</strong>.
                  </span>
                </div>
              </div>
            )}

            {campaign.remoteCampaignId && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Linked Meta Campaign ID:{" "}
                  <strong>{campaign.remoteCampaignId}</strong> (
                  {campaign.remoteStatus || "PAUSED"})
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-800">
                {successMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Lead Capture Destination
                </label>
                <select
                  value={formSource}
                  onChange={(e) =>
                    setFormSource(
                      e.target.value as "adstudiox" | "meta_instant"
                    )
                  }
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                >
                  <option value="adstudiox">
                    adstudioX Hosted Lead Form (Works Immediately)
                  </option>
                  <option value="meta_instant">
                    Meta Instant Form / Custom URL
                  </option>
                </select>
              </div>

              {formSource === "adstudiox" ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-[#141210]">
                      Select Hosted Lead Form
                    </label>
                    {onOpenLeadsPage && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLeadsPage(campaign.id);
                        }}
                        className="text-[11px] font-semibold text-[#EA580C] hover:underline cursor-pointer"
                      >
                        + Create / Manage Forms
                      </button>
                    )}
                  </div>
                  <select
                    value={localFormId}
                    onChange={(e) => setLocalFormId(e.target.value)}
                    className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                  >
                    <option value="">
                      {localForms.length > 0
                        ? "Choose an adstudioX Lead Form..."
                        : "No Lead Form created yet (click + Create above)"}
                    </option>
                    {localForms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.leadsCount} leads)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-[#141210] mb-1">
                    Ad Objective
                  </label>
                  <select
                    value={adObjective}
                    onChange={(e) =>
                      setAdObjective(
                        e.target.value as
                          | "OUTCOME_LEADS"
                          | "OUTCOME_TRAFFIC"
                          | "OUTCOME_AWARENESS"
                          | "OUTCOME_ENGAGEMENT"
                      )
                    }
                    className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                  >
                    <option value="OUTCOME_LEADS">
                      Leads (Meta Instant Form)
                    </option>
                    <option value="OUTCOME_TRAFFIC">Website Traffic</option>
                    <option value="OUTCOME_ENGAGEMENT">Engagement</option>
                    <option value="OUTCOME_AWARENESS">Reach / Awareness</option>
                  </select>
                </div>
              )}

              {formSource === "adstudiox" && localFormId && (
                <div className="sm:col-span-2 rounded-xl bg-[#FFF9F4] border border-orange-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-stone-700 truncate">
                    Live Form URL:{" "}
                    <strong className="text-[#141210]">
                      /lead-form/{localFormId}
                    </strong>
                  </span>
                  <a
                    href={`/lead-form/${localFormId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#EA580C] hover:underline shrink-0"
                  >
                    <span>Test Live Form</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {formSource === "meta_instant" &&
                adObjective === "OUTCOME_LEADS" && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#141210] mb-1">
                      Facebook Page Lead Form
                    </label>
                    <select
                      value={metaFormId}
                      onChange={(e) => setMetaFormId(e.target.value)}
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                    >
                      <option value="">
                        {metaForms.length > 0
                          ? "Select Meta Lead Gen Form..."
                          : "No Meta Lead Forms synced"}
                      </option>
                      {metaForms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.status}
                          {f.leadsCount !== null
                            ? ` · ${f.leadsCount} leads`
                            : ""}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {formSource === "meta_instant" &&
                adObjective !== "OUTCOME_LEADS" && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#141210] mb-1">
                      Destination Website URL
                    </label>
                    <input
                      type="url"
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                      placeholder="https://yoursite.com/offer"
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                    />
                  </div>
                )}

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Creative Asset (Image / Video)
                </label>
                <select
                  value={mediaAssetId}
                  onChange={(e) => setMediaAssetId(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                >
                  <option value="">Select Asset from Creative Studio...</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      [{a.kind.toUpperCase()}] {a.originalName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  CTA Button
                </label>
                <select
                  value={ctaType}
                  onChange={(e) =>
                    setCtaType(
                      e.target.value as
                        | "SIGN_UP"
                        | "LEARN_MORE"
                        | "GET_QUOTE"
                        | "APPLY_NOW"
                        | "CONTACT_US"
                        | "SEND_MESSAGE"
                    )
                  }
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                >
                  <option value="SIGN_UP">Sign Up</option>
                  <option value="LEARN_MORE">Learn More</option>
                  <option value="GET_QUOTE">Get Quote</option>
                  <option value="APPLY_NOW">Apply Now</option>
                  <option value="CONTACT_US">Contact Us</option>
                  <option value="SEND_MESSAGE">Send Message</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Daily Budget
                </label>
                <input
                  type="number"
                  min={0}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Target Country (ISO)
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                  placeholder="IN"
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Meta Ad Account (for Ads Manager sync)
                </label>
                <select
                  value={adAccountId}
                  onChange={(e) => setAdAccountId(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                >
                  <option value="">Not linked yet</option>
                  {adAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.id} · {acc.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Facebook Page (Identity)
                </label>
                <select
                  value={pageId}
                  onChange={(e) => setPageId(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                >
                  <option value="">Select Facebook Page...</option>
                  {fbPages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {igAccounts.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#141210] mb-1">
                    Instagram Account (Optional Placement Identity)
                  </label>
                  <select
                    value={igId}
                    onChange={(e) => setIgId(e.target.value)}
                    className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                  >
                    <option value="">Use Facebook Page only</option>
                    {igAccounts.map((ig) => (
                      <option key={ig.id} value={ig.id}>
                        {ig.name} {ig.subtitle ? `(${ig.subtitle})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#141210] mb-1">
                  Ad Headline *
                </label>
                <input
                  type="text"
                  required
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#141210] mb-1">
                  Primary Ad Copy *
                </label>
                <textarea
                  required
                  rows={2}
                  value={primaryText}
                  onChange={(e) => setPrimaryText(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
              <input
                type="checkbox"
                checked={activateImmediately}
                onChange={(e) => setActivateImmediately(e.target.checked)}
                className="accent-[#EA580C]"
              />
              <span>
                Activate delivery immediately when pushing to Meta Ads Manager (unchecked = <strong>PAUSED</strong>)
              </span>
            </label>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-orange-200 font-semibold text-stone-600 cursor-pointer"
              >
                Close
              </button>

              <button
                type="button"
                disabled={savingDraft}
                onClick={() => void handleSaveInApp()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] font-semibold text-[#141210] disabled:opacity-50 cursor-pointer"
              >
                {savingDraft ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-[#EA580C]" />
                )}
                <span>Save in adstudioX</span>
              </button>

              <button
                type="submit"
                disabled={
                  submitting || !adAccountId || !pageId || !mediaAssetId
                }
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Push to Meta Ads Manager</span>
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
