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
import {
  createLeadFormApi,
  deleteLeadFormApi,
} from "../services/paidLeads.api";
import type {
  CampaignOptionDto,
  CreativeAssetOptionDto,
  LeadFormDto,
  LeadFormFieldDto,
} from "../types/paidLeads.types";

interface LeadFormsManagerProps {
  forms: LeadFormDto[];
  campaigns: CampaignOptionDto[];
  assets: CreativeAssetOptionDto[];
  defaultCampaignId?: string;
  onChanged: () => Promise<void> | void;
}

const OPTIONAL_FIELDS: LeadFormFieldDto[] = [
  { key: "city", label: "City", type: "text", required: false },
  { key: "company", label: "Company / Business Name", type: "text", required: false },
  { key: "budget_note", label: "Requirement / Budget Note", type: "text", required: false },
];

export default function LeadFormsManager({
  forms,
  campaigns,
  assets,
  defaultCampaignId,
  onChanged,
}: LeadFormsManagerProps) {
  const [showCreate, setShowCreate] = useState(forms.length === 0);
  const [campaignId, setCampaignId] = useState(defaultCampaignId || "");
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [mediaAssetId, setMediaAssetId] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Get Free Quote");
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState("");
  const [thankYouMessage, setThankYouMessage] = useState(
    "Thanks! Our team received your details and will call you shortly."
  );
  const [extraKeys, setExtraKeys] = useState<string[]>(["city"]);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleExtra = (key: string) => {
    setExtraKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrMsg(null);

    const fields: LeadFormFieldDto[] = [
      { key: "full_name", label: "Full Name", type: "text", required: true },
      { key: "email", label: "Email Address", type: "email", required: true },
      { key: "phone", label: "Phone / WhatsApp", type: "tel", required: true },
      ...OPTIONAL_FIELDS.filter((f) => extraKeys.includes(f.key)),
    ];

    const res = await createLeadFormApi({
      campaignId: campaignId || undefined,
      name,
      headline,
      description,
      mediaAssetId: mediaAssetId || undefined,
      fields,
      ctaLabel,
      privacyPolicyUrl: privacyPolicyUrl || undefined,
      thankYouMessage,
    });

    if (!res.ok) {
      setErrMsg(res.message);
      setSaving(false);
      return;
    }

    setName("");
    setHeadline("");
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
            Hosted Lead Forms &amp; Ad Creative Links
          </h2>
          <p className="text-xs text-stone-500">
            Create lead capture forms attached to your Video/Image creative, open &amp; test them immediately, or use the link inside Meta/LinkedIn ads.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showCreate ? "Close Builder" : "New Lead Form"}</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-[#FFFBF7] border border-orange-200 p-5 space-y-4 text-xs"
        >
          {errMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
            >
              {errMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Internal Form Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Demo Inquiry Form"
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Link to Campaign
              </label>
              <select
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              >
                <option value="">Unassigned / General</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.channel} · {c.campaignType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Attach Video / Image Creative
              </label>
              <select
                value={mediaAssetId}
                onChange={(e) => setMediaAssetId(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              >
                <option value="">No media creative (Text form)</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.kind.toUpperCase()}] {a.originalName}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#141210] mb-1">
                Public Headline Shown on Form *
              </label>
              <input
                type="text"
                required
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. Get Your Custom Marketing Audit in 24 Hours"
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Submit Button Label
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-semibold text-[#141210] mb-1">
                Offer Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain your offer or what happens after they submit..."
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#141210] mb-1">
                Thank You Message
              </label>
              <input
                type="text"
                value={thankYouMessage}
                onChange={(e) => setThankYouMessage(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Privacy Policy URL (Optional)
              </label>
              <input
                type="url"
                value={privacyPolicyUrl}
                onChange={(e) => setPrivacyPolicyUrl(e.target.value)}
                placeholder="https://adstudiox.com/privacy"
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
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
                    className={`px-3 py-1 rounded-full border font-semibold cursor-pointer ${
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

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-orange-200 font-semibold text-stone-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#EA580C] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Lead Form</span>
            </button>
          </div>
        </form>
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
                <p className="text-stone-600 font-medium">{form.headline}</p>
                {form.campaignName && (
                  <p className="text-[11px] text-stone-500">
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

