"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Loader2,
  Search,
  Square,
  X,
} from "lucide-react";
import type { CrmFieldDefinition } from "@/Backend/CRM/crm.types";

interface CrmColumnCustomizerModalProps {
  open: boolean;
  reportName: string;
  availableFields: CrmFieldDefinition[];
  selectedColumns: string[];
  saving: boolean;
  title?: string;
  infoBanner?: string;
  confirmLabel?: string;
  onClose: () => void;
  onSave: (orderedColumns: string[]) => Promise<void>;
}

const QUICK_DEFAULT_KEYS = new Set([
  "external_lead_id",
  "firstname",
  "First_Name",
  "lastname",
  "Last_Name",
  "email",
  "Email",
  "phone",
  "Phone",
  "mobilephone",
  "Mobile",
  "company",
  "Company",
  "hs_lead_status",
  "Lead_Status",
]);

export default function CrmColumnCustomizerModal({
  open,
  reportName,
  availableFields,
  selectedColumns,
  saving,
  title,
  infoBanner,
  confirmLabel,
  onClose,
  onSave,
}: CrmColumnCustomizerModalProps): React.ReactElement | null {
  const [draftOrder, setDraftOrder] = useState<string[]>(selectedColumns);
  const [search, setSearch] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const fieldByKey = useMemo(
    () => new Map(availableFields.map((f) => [f.key, f])),
    [availableFields]
  );

  const filteredFields = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return availableFields;
    return availableFields.filter(
      (f) =>
        f.key.toLowerCase().includes(q) ||
        f.label.toLowerCase().includes(q) ||
        (f.sampleValue && f.sampleValue.toLowerCase().includes(q))
    );
  }, [availableFields, search]);

  if (!open) return null;

  const selectedSet = new Set(draftOrder);

  const toggleField = (key: string) => {
    setLocalError(null);
    setDraftOrder((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const moveColumn = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftOrder.length) return;
    setDraftOrder((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleSelectDefaults = () => {
    setLocalError(null);
    const defaults = availableFields
      .filter((f) => QUICK_DEFAULT_KEYS.has(f.key))
      .map((f) => f.key)
      .slice(0, 8);
    if (defaults.length > 0) {
      setDraftOrder(defaults);
    } else {
      setDraftOrder(availableFields.slice(0, 8).map((f) => f.key));
    }
  };

  const handleSave = async () => {
    if (draftOrder.length === 0) {
      setLocalError("Please select at least one CRM field to display.");
      return;
    }
    setLocalError(null);
    await onSave(draftOrder);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Customize CRM Display Fields & Column Order"
    >
      <div className="w-full max-w-4xl rounded-2xl bg-white border border-orange-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-orange-100 bg-[#FFFBF7]">
          <div>
            <h3 className="text-base font-bold text-[#141210]">
              {title || "Select Fields & Column Order"}
            </h3>
            <p className="text-xs text-stone-500">
              Choose which fields from <strong>{reportName}</strong> to display and order them left-to-right (#1 First → #2 Next → #3...).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-orange-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {infoBanner && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
            {infoBanner}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-orange-100 flex-1 min-h-0">
          {/* Left: Available Fields */}
          <div className="p-5 flex flex-col min-h-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                All CRM Fields ({availableFields.length})
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectDefaults}
                  className="text-[11px] font-semibold text-[#EA580C] hover:underline cursor-pointer"
                >
                  Recommended
                </button>
                <span className="text-stone-300">|</span>
                <button
                  type="button"
                  onClick={() => setDraftOrder([])}
                  className="text-[11px] font-medium text-stone-500 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search field name, API key, or sample..."
                className="w-full rounded-xl border border-orange-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[46vh]">
              {filteredFields.map((field) => {
                const checked = selectedSet.has(field.key);
                return (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => toggleField(field.key)}
                    className={`w-full text-left flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
                      checked
                        ? "border-orange-300 bg-[#FFF9F4]"
                        : "border-orange-100 bg-white hover:bg-orange-50/40"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#141210] truncate">
                          {field.label}
                        </span>
                        <code className="text-[10px] font-mono text-stone-400 truncate max-w-[45%]">
                          {field.key}
                        </code>
                      </div>
                      {field.sampleValue && (
                        <p className="text-[10px] text-stone-500 truncate mt-0.5">
                          Sample: {field.sampleValue}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Display Order */}
          <div className="p-5 flex flex-col min-h-0 space-y-3 bg-[#FFFDFB]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                Display Order ({draftOrder.length} Selected)
              </p>
              <span className="text-[10px] text-stone-400">
                Top = Column #1 (First)
              </span>
            </div>

            {draftOrder.length === 0 ? (
              <div className="rounded-xl border border-dashed border-orange-200 p-6 text-center text-xs text-stone-500">
                Select one or more CRM fields on the left to build your table column order.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[52vh]">
                {draftOrder.map((key, index) => {
                  const def = fieldByKey.get(key);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center justify-center rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-[#EA580C] shrink-0">
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#141210] truncate">
                            {def?.label || key}
                          </p>
                          <code className="block text-[10px] font-mono text-stone-400 truncate">
                            {key}
                          </code>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveColumn(index, -1)}
                          aria-label={`Move ${key} earlier`}
                          className="rounded-lg border border-orange-200 p-1 text-stone-600 hover:bg-orange-50 cursor-pointer disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === draftOrder.length - 1}
                          onClick={() => moveColumn(index, 1)}
                          aria-label={`Move ${key} later`}
                          className="rounded-lg border border-orange-200 p-1 text-stone-600 hover:bg-orange-50 cursor-pointer disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleField(key)}
                          aria-label={`Remove ${key}`}
                          className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {localError && (
          <div className="px-6 py-2 bg-red-50 border-t border-red-200 text-xs text-red-700">
            {localError}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-orange-100 bg-[#FFFBF7]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-orange-200 bg-white px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-orange-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || draftOrder.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmLabel || "Apply Field Selection & Order"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

