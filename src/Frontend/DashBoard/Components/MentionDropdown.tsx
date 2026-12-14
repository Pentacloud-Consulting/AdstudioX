"use client";

import React, { useState } from "react";
import { Building2, Loader2, Search } from "lucide-react";
import {
  filterMentionCandidates,
  type MentionCandidate,
  parseLinkedInCompanyVanityName,
} from "@/Backend/lib/linkedin/mentions";

interface MentionDropdownProps {
  query: string;
  candidates: MentionCandidate[];
  activeIndex: number;
  onSelect: (candidate: MentionCandidate) => void;
  onLookupResolved: (candidate: MentionCandidate) => void;
  onClose: () => void;
}

export default function MentionDropdown({
  query,
  candidates,
  activeIndex,
  onSelect,
  onLookupResolved,
  onClose,
}: MentionDropdownProps) {
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualId, setManualId] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  const filtered = filterMentionCandidates(candidates, query);
  const parsedSlug = parseLinkedInCompanyVanityName(query);

  const handleLookup = async () => {
    if (!parsedSlug || lookingUp) return;
    setLookingUp(true);
    setLookupError(null);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/organizations/lookup?query=${encodeURIComponent(
          query.trim()
        )}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        organization?: {
          organizationId: string;
          urn: string;
          name: string;
          vanityName: string;
        } | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setLookupError(
          data.error || "Could not look up that LinkedIn company page."
        );
        return;
      }
      if (!data.organization) {
        setLookupError("No LinkedIn company page found for that name or URL.");
        return;
      }
      const candidate: MentionCandidate = {
        organizationId: data.organization.organizationId,
        urn: data.organization.urn,
        name: data.organization.name,
        vanityName: data.organization.vanityName,
        source: "lookup",
      };
      onLookupResolved(candidate);
      onSelect(candidate);
    } catch {
      setLookupError("Network error while looking up that company page.");
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-xl bg-white border border-orange-200 shadow-lg p-2 space-y-1.5 text-xs">
      <div className="flex items-center justify-between px-2 py-1 text-[11px] text-stone-500 border-b border-orange-100">
        <span>Only company pages can be mentioned.</span>
        <button
          type="button"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-700 cursor-pointer"
        >
          Esc
        </button>
      </div>

      {filtered.length > 0 ? (
        <div className="max-h-44 overflow-y-auto space-y-1">
          {filtered.map((item, idx) => (
            <button
              key={item.urn}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(item);
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer ${
                idx === activeIndex
                  ? "bg-orange-50 text-[#EA580C]"
                  : "hover:bg-[#FFFBF7] text-[#141210]"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                <span className="font-semibold truncate">{item.name}</span>
              </span>
              <span className="text-[10px] text-stone-400 shrink-0">
                {item.source === "managed"
                  ? "Managed page"
                  : item.source === "session"
                  ? "Recent"
                  : "Verified"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="px-2.5 py-1.5 text-[11px] text-stone-500">
          No matching managed pages.
        </p>
      )}

      {parsedSlug && (
        <div className="pt-1 border-t border-orange-100">
          <button
            type="button"
            disabled={lookingUp}
            onMouseDown={(e) => {
              e.preventDefault();
              void handleLookup();
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF9F4] border border-orange-200 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-60"
          >
            {lookingUp ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>
              {lookingUp
                ? "Looking up page..."
                : `Look up "${parsedSlug}" on LinkedIn`}
            </span>
          </button>
        </div>
      )}

      {lookupError && (
        <p className="px-2 py-1 text-[11px] text-red-600">{lookupError}</p>
      )}

      <div className="pt-1 border-t border-orange-100">
        {!showManual ? (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              setShowManual(true);
            }}
            className="text-[11px] font-semibold text-stone-500 hover:text-[#EA580C] px-2 py-1 cursor-pointer"
          >
            + Add by company ID
          </button>
        ) : (
          <div
            className="p-2 space-y-2 bg-[#FFFBF7] rounded-lg border border-orange-100"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={manualName}
                onChange={(e) => {
                  setManualName(e.target.value);
                  setManualError(null);
                }}
                placeholder="Company name"
                className="rounded-lg bg-white border border-orange-200 px-2 py-1 text-xs"
              />
              <input
                type="text"
                value={manualId}
                onChange={(e) => {
                  setManualId(e.target.value);
                  setManualError(null);
                }}
                placeholder="Numeric ID"
                className="rounded-lg bg-white border border-orange-200 px-2 py-1 text-xs"
              />
            </div>
            {manualError && (
              <p className="text-[11px] text-red-600">{manualError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const name = manualName.trim();
                  const id = manualId.trim();
                  if (!name) {
                    setManualError("Enter company name.");
                    return;
                  }
                  if (!/^\d+$/.test(id)) {
                    setManualError("Enter a valid numeric company ID.");
                    return;
                  }
                  const candidate: MentionCandidate = {
                    organizationId: id,
                    urn: `urn:li:organization:${id}`,
                    name,
                    source: "session",
                  };
                  onLookupResolved(candidate);
                  onSelect(candidate);
                  setManualName("");
                  setManualId("");
                  setShowManual(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer"
              >
                Insert
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowManual(false);
                  setManualError(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-stone-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
