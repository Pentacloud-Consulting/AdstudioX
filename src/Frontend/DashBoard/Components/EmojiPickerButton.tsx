"use client";

import React, { useEffect, useRef, useState } from "react";
import { Search, Smile } from "lucide-react";
import {
  applySkinTone,
  EMOJI_CATEGORIES,
  type EmojiCategory,
  pushRecentEmoji,
  searchEmojis,
  SKIN_TONES,
} from "@/Backend/lib/linkedin/emoji-data";

interface EmojiPickerButtonProps {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}

export default function EmojiPickerButton({
  onSelect,
  disabled = false,
  label = "Emoji",
  compact = false,
}: EmojiPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<EmojiCategory>("Smileys");
  const [query, setQuery] = useState("");
  const [skinTone, setSkinTone] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("mousedown", handleClick);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("mousedown", handleClick);
    };
  }, [open]);

  const results = searchEmojis(query, category);

  const handlePick = (emoji: string) => {
    setRecents((prev) => pushRecentEmoji(prev, emoji));
    onSelect(emoji);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={
          compact
            ? "inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white border border-orange-200 text-[#141210] hover:border-[#EA580C] cursor-pointer disabled:opacity-50"
            : "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 text-xs font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer disabled:opacity-50"
        }
      >
        <Smile className="w-3.5 h-3.5 text-[#EA580C]" />
        {!compact && <span>{label}</span>}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Emoji picker"
          className="absolute left-0 bottom-full mb-2 z-50 w-80 max-w-[90vw] rounded-2xl bg-white border border-orange-200 shadow-xl p-3 space-y-2.5 text-xs"
        >
          {/* Search box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search emojis..."
              autoFocus
              className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 pl-8 pr-2.5 py-1.5 text-xs text-[#141210] focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          {/* Category tabs */}
          <div
            role="tablist"
            aria-label="Emoji categories"
            className="flex items-center justify-between gap-1 border-b border-orange-100 pb-1.5"
          >
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={!query && category === cat.id}
                title={cat.id}
                onClick={() => {
                  setQuery("");
                  setCategory(cat.id);
                }}
                className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm cursor-pointer ${
                  !query && category === cat.id
                    ? "bg-orange-100 ring-1 ring-[#EA580C]"
                    : "hover:bg-orange-50"
                }`}
              >
                {cat.icon}
              </button>
            ))}
          </div>

          {/* Skin tone selector (People tab or search) */}
          {(category === "People" || query.trim().length > 0) && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] text-stone-500">Skin tone</span>
              <div className="flex items-center gap-1.5">
                {SKIN_TONES.map((tone) => (
                  <button
                    key={tone.label}
                    type="button"
                    title={tone.label}
                    aria-label={`Skin tone ${tone.label}`}
                    onClick={() => setSkinTone(tone.id)}
                    style={{ backgroundColor: tone.swatch }}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      skinTone === tone.id
                        ? "ring-2 ring-[#EA580C] border-white"
                        : "border-stone-300"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Recently used row (React state only) */}
          {recents.length > 0 && !query.trim() && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                Recently used
              </p>
              <div className="flex flex-wrap gap-1">
                {recents.map((em) => (
                  <button
                    key={`recent-${em}`}
                    type="button"
                    onClick={() => handlePick(em)}
                    className="w-8 h-8 rounded-lg hover:bg-orange-50 text-base flex items-center justify-center cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Scrollable grid */}
          <div className="max-h-52 overflow-y-auto grid grid-cols-8 gap-1 pr-1">
            {results.length > 0 ? (
              results.map((entry) => {
                const rendered = applySkinTone(entry, skinTone);
                return (
                  <button
                    key={`${entry.category}-${entry.name}`}
                    type="button"
                    title={entry.name}
                    aria-label={entry.name}
                    onClick={() => handlePick(rendered)}
                    className="w-8 h-8 rounded-lg hover:bg-orange-50 text-base flex items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                  >
                    {rendered}
                  </button>
                );
              })
            ) : (
              <p className="col-span-8 text-center text-stone-400 py-6">
                No matching emojis.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
