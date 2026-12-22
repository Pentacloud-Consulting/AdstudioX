"use client";

import React, { useState } from "react";
import { Loader2, Pencil, X } from "lucide-react";

export interface EditableCampaignItem {
  id: string;
  name: string;
  objective: string;
  campaignType: "organic" | "paid";
  channel: "facebook" | "instagram" | "linkedin";
  status: "active" | "inactive" | "scheduled" | "completed";
  budget: number;
  currency: string;
  startDate: string;
  endDate: string;
  targetAccountId?: string;
  targetAccountName?: string;
}

export interface EditableSocialTarget {
  id: string;
  platform: "facebook" | "instagram" | "linkedin";
  name: string;
  subtitle?: string;
}

interface EditCampaignModalProps {
  campaign: EditableCampaignItem;
  targets: EditableSocialTarget[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export default function EditCampaignModal({
  campaign,
  targets,
  onClose,
  onSaved,
}: EditCampaignModalProps) {
  const [name, setName] = useState(campaign.name);
  const [objective, setObjective] = useState(campaign.objective);
  const [campaignType, setCampaignType] = useState<"organic" | "paid">(
    campaign.campaignType
  );
  const [channel, setChannel] = useState<"facebook" | "instagram" | "linkedin">(
    campaign.channel
  );
  const [status, setStatus] = useState<
    "active" | "inactive" | "scheduled" | "completed"
  >(campaign.status);
  const [targetId, setTargetId] = useState(campaign.targetAccountId || "");
  const [budget, setBudget] = useState(String(campaign.budget ?? 0));
  const [startDate, setStartDate] = useState(campaign.startDate.slice(0, 10));
  const [endDate, setEndDate] = useState(campaign.endDate.slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const channelTargets = targets.filter((t) => t.platform === channel);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const selectedTarget = channelTargets.find((t) => t.id === targetId);
      const res = await fetch("/api/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: campaign.id,
          name,
          objective,
          campaignType,
          channel,
          status,
          budget: campaignType === "paid" ? Number(budget) || 0 : 0,
          currency: campaign.currency || "USD",
          startDate,
          endDate,
          targetAccountId: selectedTarget?.id ?? targetId,
          targetAccountName:
            selectedTarget?.name ?? campaign.targetAccountName ?? "",
        }),
      });
      const text = await res.text();
      const data = (text ? JSON.parse(text) : {}) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to update campaign.");
      }
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to update campaign."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-campaign-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141210]/45 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl rounded-[24px] bg-white border border-orange-200 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-orange-100">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#FFF9F4] border border-orange-200 text-[#EA580C] flex items-center justify-center">
              <Pencil className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="edit-campaign-title"
                className="text-base font-semibold text-[#141210]"
              >
                Edit Campaign
              </h2>
              <p className="text-xs text-stone-500">
                Update campaign details, channel, status, or schedule dates.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="p-2 rounded-xl text-stone-500 hover:text-[#EA580C] hover:bg-orange-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Campaign Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(
                    e.target.value as
                      | "active"
                      | "inactive"
                      | "scheduled"
                      | "completed"
                  )
                }
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
              </select>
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
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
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
                value={channel}
                onChange={(e) => {
                  setChannel(
                    e.target.value as "facebook" | "instagram" | "linkedin"
                  );
                  setTargetId("");
                }}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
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
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              >
                <option value="">Select connected account...</option>
                {channelTargets.map((t) => (
                  <option key={`${t.platform}-${t.id}`} value={t.id}>
                    {t.name} {t.subtitle ? `(${t.subtitle})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {campaignType === "paid" && (
              <div>
                <label className="block font-semibold text-[#141210] mb-1">
                  Budget ({campaign.currency || "USD"})
                </label>
                <input
                  type="number"
                  min={0}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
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
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#141210] mb-1">
                Objective *
              </label>
              <input
                type="text"
                required
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-sm outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-orange-200 text-xs font-semibold text-stone-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

