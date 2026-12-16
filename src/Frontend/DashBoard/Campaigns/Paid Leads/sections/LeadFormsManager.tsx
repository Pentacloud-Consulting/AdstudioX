"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { AdCreativeUploadBox, MetaAdLivePreview } from "../../shared";
import {
  createLeadFormApi,
  deleteLeadFormApi,
} from "../services/paidLeads.api";
import type {
  CampaignOptionDto,
  CreativeAssetOptionDto,
  LeadFormDto,
  LeadFormFieldDto,
  PaidAdAspectRatioDto,
  PaidPlacementTargetDto,
} from "../types/paidLeads.types";

interface LeadFormsManagerProps {
  forms: LeadFormDto[];
  campaigns: CampaignOptionDto[];
  assets: CreativeAssetOptionDto[];
  defaultCampaignId?: string;
  fbPageName?: string;
  igHandle?: string;
  onChanged: () => Promise<void> | void;
}

const OPTIONAL_FIELDS: LeadFormFieldDto[] = [
  { key: "city", label: "City", type: "text", required: false },
  {
    key: "company",
    label: "Company / Business Name",
    type: "text",
    required: false,
  },
  {
    key: "budget_note",
    label: "Requirement / Budget Note",
    type: "text",
    required: false,
  },
];

const CTA_LABELS: Record<
  | "SIGN_UP"
  | "LEARN_MORE"
  | "GET_QUOTE"
  | "APPLY_NOW"
  | "CONTACT_US"
  | "SEND_MESSAGE",
  string
> = {
  SIGN_UP: "Sign Up",
  LEARN_MORE: "Learn More",
  GET_QUOTE: "Get Quote",
  APPLY_NOW: "Apply Now",
  CONTACT_US: "Contact Us",
  SEND_MESSAGE: "Send Message",
};

const RATIO_OPTIONS: Array<{ value: PaidAdAspectRatioDto; label: string }> = [
  { value: "original", label: "Original (No Crop)" },
  { value: "1:1", label: "1:1 (Square Feed)" },
  { value: "4:5", label: "4:5 (Portrait Feed)" },
  { value: "1.91:1", label: "1.91:1 (Landscape)" },
  { value: "9:16", label: "9:16 (Reels / Story)" },
];

const PLACEMENT_OPTIONS: Array<{ value: PaidPlacementTargetDto; label: string }> = [
  { value: "facebook", label: "Facebook Only" },
  { value: "instagram", label: "Instagram Only" },
  { value: "both", label: "Both FB & IG" },
];

export default function LeadFormsManager({
  forms,
  campaigns,
  assets,
  defaultCampaignId,
  fbPageName,
  igHandle,
  onChanged,
}: LeadFormsManagerProps) {
  const [showCreate, setShowCreate] = useState(forms.length === 0);
  const [campaignId, setCampaignId] = useState(defaultCampaignId || "");
  const [name, setName] = useState("");
  const [primaryText, setPrimaryText] = useState("");
  const [headline, setHeadline] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [mediaAssetId, setMediaAssetId] = useState("");
  const [placementTarget, setPlacementTarget] =
    useState<PaidPlacementTargetDto>("both");
  const [fbAspectRatio, setFbAspectRatio] =
    useState<PaidAdAspectRatioDto>("original");
  const [igAspectRatio, setIgAspectRatio] =
    useState<PaidAdAspectRatioDto>("original");
  const [ctaType, setCtaType] = useState<
    | "SIGN_UP"
    | "LEARN_MORE"
    | "GET_QUOTE"
    | "APPLY_NOW"
    | "CONTACT_US"
    | "SEND_MESSAGE"
  >("GET_QUOTE");
  const [ctaLabel, setCtaLabel] = useState("Get Free Quote");
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState("");
  const [thankYouMessage, setThankYouMessage] = useState(
    "Thanks! Our team received your details and will call you shortly."
  );
  const [extraKeys, setExtraKeys] = useState<string[]>(["city"]);
  const [localAssets, setLocalAssets] =
    useState<CreativeAssetOptionDto[]>(assets);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const availableAssets = localAssets.length > 0 ? localAssets : assets;
  const selectedAsset = availableAssets.find((a) => a.id === mediaAssetId);
  const selectedCampaign = campaigns.find((c) => c.id === campaignId);

  const toggleExtra = (key: string) => {
    setExtraKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const activeFields: LeadFormFieldDto[] = [
    { key: "full_name", label: "Full Name", type: "text", required: true },
    { key: "email", label: "Email Address", type: "email", required: true },
    { key: "phone", label: "Phone / WhatsApp", type: "tel", required: true },
    ...OPTIONAL_FIELDS.filter((f) => extraKeys.includes(f.key)),
  ];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg(null);

    const res = await createLeadFormApi({
      campaignId: campaignId || undefined,
      name,
      headline,
      subtitle: subtitle || undefined,
      primaryText: primaryText || undefined,
      description,
      mediaAssetId: mediaAssetId || undefined,
      fields: activeFields,
      ctaType,
      ctaLabel,
      placementTarget,
      fbAspectRatio,
      igAspectRatio,
      privacyPolicyUrl: privacyPolicyUrl || undefined,
      thankYouMessage,
    });

    if (!res.ok) {
      setErrMsg(res.message);
      setSaving(false);
      return;
    }

    setName("");
    setPrimaryText("");
    setHeadline("");
    setSubtitle("");
    setDescription("");
    setMediaAssetId("");
    setShowCreate(false);
    setSaving(false);
    await onChanged();
  };

  const handleCopyUrl = async (formId: string) => {
    const url = `${window.location.origin}/lead-form/${formId}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(formId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#141210]">
            Ad Creative &amp; Hosted Lead Form Builder
          </h2>
          <p className="text-xs text-stone-500">
            Upload your Ad Video or Image, enter Title, Subtitle, Primary Copy, and CTA, and preview Facebook, Instagram, and Lead Form live on the right.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showCreate ? "Close Builder" : "New Ad & Lead Form"}</span>
        </button>
      </div>

      {showCreate && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreate}
            className="xl:col-span-7 rounded-2xl bg-[#FFFBF7] border border-orange-200 p-6 space-y-5 text-xs"
          >
            {errMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
              >
                {errMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Internal Form / Ad Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. ZuhaibPaid Video Lead Ad"
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Link to Campaign
                </label>
                <select
                  value={campaignId}
                  onChange={(e) => setCampaignId(e.target.value)}
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                >
                  <option value="">Unassigned / General</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.channel} · {c.campaignType})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-orange-200/80 p-4 space-y-4">
              <div className="space-y-1.5">
                <span className="block font-semibold text-[#141210]">
                  Run Ad On (Placement)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PLACEMENT_OPTIONS.map((opt) => {
                    const active = placementTarget === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPlacementTarget(opt.value)}
                        className={`px-3 py-2 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#EA580C] text-white border-[#EA580C] shadow-xs"
                            : "bg-[#FFFBF7] text-stone-700 border-orange-200 hover:border-[#EA580C]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {placementTarget !== "instagram" && (
                  <div>
                    <label className="block font-semibold text-[#141210] mb-1.5">
                      Facebook Ad Ratio
                    </label>
                    <select
                      value={fbAspectRatio}
                      onChange={(e) =>
                        setFbAspectRatio(e.target.value as PaidAdAspectRatioDto)
                      }
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
                    >
                      {RATIO_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {placementTarget !== "facebook" && (
                  <div>
                    <label className="block font-semibold text-[#141210] mb-1.5">
                      Instagram Ad Ratio
                    </label>
                    <select
                      value={igAspectRatio}
                      onChange={(e) =>
                        setIgAspectRatio(e.target.value as PaidAdAspectRatioDto)
                      }
                      className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
                    >
                      {RATIO_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <AdCreativeUploadBox
              assets={availableAssets}
              selectedAssetId={mediaAssetId}
              onSelectAsset={setMediaAssetId}
              onAssetUploaded={(newAsset) =>
                setLocalAssets((prev) => [newAsset, ...prev])
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Primary Ad Text (Caption shown on FB / IG)
                </label>
                <textarea
                  rows={2}
                  value={primaryText}
                  onChange={(e) => setPrimaryText(e.target.value)}
                  placeholder="Write the main Sponsored Post caption people read..."
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Ad Title / Headline *
                </label>
                <input
                  type="text"
                  required
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Get Your Free Marketing Audit"
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Ad Subtitle (Under Headline)
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Reply within 24 hours · Limited slots"
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Ad CTA Button Type
                </label>
                <select
                  value={ctaType}
                  onChange={(e) => {
                    const next = e.target.value as typeof ctaType;
                    setCtaType(next);
                    setCtaLabel(CTA_LABELS[next]);
                  }}
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                >
                  <option value="GET_QUOTE">Get Quote</option>
                  <option value="SIGN_UP">Sign Up</option>
                  <option value="LEARN_MORE">Learn More</option>
                  <option value="APPLY_NOW">Apply Now</option>
                  <option value="CONTACT_US">Contact Us</option>
                  <option value="SEND_MESSAGE">Send Message</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Form Submit Button Text
                </label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Offer / Form Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain your offer or what happens after they submit..."
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Thank You Message
                </label>
                <input
                  type="text"
                  value={thankYouMessage}
                  onChange={(e) => setThankYouMessage(e.target.value)}
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#141210] mb-1.5">
                  Privacy Policy URL (Optional)
                </label>
                <input
                  type="url"
                  value={privacyPolicyUrl}
                  onChange={(e) => setPrivacyPolicyUrl(e.target.value)}
                  placeholder="https://adstudiox.com/privacy"
                  className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-orange-200/70">
              <span className="block font-semibold text-[#141210]">
                Form Fields (Full Name, Email &amp; Phone included automatically):
              </span>
              <div className="flex flex-wrap gap-2">
                {OPTIONAL_FIELDS.map((f) => {
                  const active = extraKeys.includes(f.key);
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => toggleExtra(f.key)}
                      className={`px-3.5 py-1.5 rounded-full border font-semibold cursor-pointer ${
                        active
                          ? "bg-[#EA580C] text-white border-[#EA580C]"
                          : "bg-white text-stone-600 border-orange-200"
                      }`}
                    >
                      + {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-orange-200/70">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2.5 rounded-xl border border-orange-200 font-semibold text-stone-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Lead Form</span>
              </button>
            </div>
          </form>

          <div className="xl:col-span-5 xl:sticky xl:top-6">
            <MetaAdLivePreview
              defaultChannel={selectedCampaign?.channel || "facebook"}
              placementTarget={placementTarget}
              fbAspectRatio={fbAspectRatio}
              igAspectRatio={igAspectRatio}
              pageName={fbPageName || "Daily Finds Hub"}
              igHandle={igHandle || "@pihu.piyu_"}
              primaryText={primaryText}
              headline={headline}
              subtitle={subtitle}
              description={description}
              ctaLabel={ctaLabel || CTA_LABELS[ctaType]}
              mediaPreviewUrl={selectedAsset?.previewUrl}
              mediaKind={selectedAsset?.kind}
              formFields={activeFields}
            />
          </div>
        </div>
      )}

      {forms.length === 0 ? (
        <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-xs text-stone-500">
          No Lead Forms created yet. Create one above to get a live capture link.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {forms.map((form) => (
            <article
              key={form.id}
              className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-4 flex flex-col justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#141210]">
                    {form.name}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 tabular-nums">
                    {form.leadsCount} leads
                  </span>
                </div>
                <p className="text-stone-700 font-medium">{form.headline}</p>
                {form.subtitle && (
                  <p className="text-[11px] text-stone-500">{form.subtitle}</p>
                )}
                {form.campaignName && (
                  <p className="text-[11px] text-[#EA580C] font-medium">
                    Campaign: {form.campaignName} ({form.channel})
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl(form.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
                >
                  {copiedId === form.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied URL</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Copy Form Link</span>
                    </>
                  )}
                </button>

                <a
                  href={`/lead-form/${form.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF9F4] border border-orange-200 font-semibold text-[#EA580C] hover:border-[#EA580C]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open / Test Form</span>
                </a>

                <button
                  type="button"
                  aria-label={`Delete ${form.name}`}
                  onClick={async () => {
                    await deleteLeadFormApi(form.id);
                    await onChanged();
                  }}
                  className="ml-auto p-1.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
