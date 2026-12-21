"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Loader2, MessageSquareReply, Plus, Send, Trash2 } from "lucide-react";
import type {
  AutomationPlatform,
  KeywordMatchType,
  MetaAutomationRule,
} from "@/Backend/Meta/automation";

interface MetaAutomationPanelProps {
  platform: "facebook" | "instagram";
}

export default function MetaAutomationPanel({
  platform,
}: MetaAutomationPanelProps): React.ReactElement {
  const [rules, setRules] = useState<MetaAutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [rulePlatform, setRulePlatform] = useState<AutomationPlatform>(platform);
  const [matchType, setMatchType] = useState<KeywordMatchType>("contains");
  const [keywordsText, setKeywordsText] = useState("price, link, info");
  const [replyCommentText, setReplyCommentText] = useState(
    "Thanks for commenting! Check your DM for details."
  );
  const [sendDmText, setSendDmText] = useState(
    "Hi! Here are the details you requested."
  );

  const loadRules = useCallback(async () => {
    try {
      const res = await fetch("/api/integrations/meta/automation", {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        rules?: MetaAutomationRule[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to load automation rules.");
        return;
      }
      setError(null);
      setRules(
        (data.rules || []).filter(
          (r) => r.platform === "all" || r.platform === platform
        )
      );
    } catch {
      setError("Network error loading comment automation rules.");
    } finally {
      setLoading(false);
    }
  }, [platform]);

  useEffect(() => {
    let active = true;
    fetch("/api/integrations/meta/automation", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }: { ok: boolean; data: { ok?: boolean; rules?: MetaAutomationRule[]; error?: string } }) => {
        if (!active) return;
        if (!ok || !data.ok) {
          setError(data.error || "Failed to load automation rules.");
          return;
        }
        setError(null);
        setRules(
          (data.rules || []).filter(
            (r) => r.platform === "all" || r.platform === platform
          )
        );
      })
      .catch(() => {
        if (active) setError("Network error loading comment automation rules.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [platform]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/integrations/meta/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || `${platform} Comment-to-DM`,
          platform: rulePlatform,
          keywordMatchType: matchType,
          keywords: keywordsText
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
          replyCommentText: replyCommentText.trim() || null,
          sendDmText: sendDmText.trim() || null,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to create rule.");
        return;
      }
      setName("");
      setShowForm(false);
      await loadRules();
    } catch {
      setError("Network error creating rule.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (rule: MetaAutomationRule) => {
    try {
      await fetch("/api/integrations/meta/automation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: rule.id, enabled: !rule.enabled }),
      });
      await loadRules();
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch(
        `/api/integrations/meta/automation?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      await loadRules();
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-[#EA580C]">
            <Bot className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#141210]">
              Comment Auto-Reply &amp; Comment-to-DM
            </h3>
            <p className="text-[11px] text-stone-500">
              Automatically reply to {platform} comments and send a Private DM when keywords match.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? "Close" : "New Rule"}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-xl border border-orange-200 bg-white p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Rule Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Price Inquiry DM"
                className="w-full rounded-lg border border-orange-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Channel
              </label>
              <select
                value={rulePlatform}
                onChange={(e) =>
                  setRulePlatform(e.target.value as AutomationPlatform)
                }
                className="w-full rounded-lg border border-orange-200 px-3 py-2 bg-white"
              >
                <option value="all">Facebook + Instagram</option>
                <option value="facebook">Facebook Only</option>
                <option value="instagram">Instagram Only</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Match Type
              </label>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as KeywordMatchType)}
                className="w-full rounded-lg border border-orange-200 px-3 py-2 bg-white"
              >
                <option value="contains">Contains Keyword</option>
                <option value="exact">Exact Match</option>
                <option value="any">Any Comment</option>
              </select>
            </div>
          </div>

          {matchType !== "any" && (
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Trigger Keywords (comma-separated)
              </label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="price, link, dm, buy"
                className="w-full rounded-lg border border-orange-200 px-3 py-2"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Public Comment Auto-Reply (optional)
              </label>
              <textarea
                rows={2}
                value={replyCommentText}
                onChange={(e) => setReplyCommentText(e.target.value)}
                className="w-full rounded-lg border border-orange-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141210] mb-1">
                Comment-to-DM Private Message (optional)
              </label>
              <textarea
                rows={2}
                value={sendDmText}
                onChange={(e) => setSendDmText(e.target.value)}
                className="w-full rounded-lg border border-orange-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Automation Rule</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-stone-500 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          <span>Loading automation rules...</span>
        </div>
      ) : rules.length === 0 ? (
        <p className="text-xs text-stone-500">
          No comment automation rules yet. Click &quot;New Rule&quot; to set up auto-reply or comment-to-DM.
        </p>
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-orange-100 bg-white px-4 py-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[#141210]">{rule.name}</span>
                  <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C] uppercase">
                    {rule.platform}
                  </span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                    {rule.keywordMatchType === "any"
                      ? "All comments"
                      : `${rule.keywordMatchType}: ${rule.keywords.join(", ")}`}
                  </span>
                  <span className="text-[10px] text-stone-400">
                    Triggered {rule.triggerCount}x
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-600">
                  {rule.replyCommentText && (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquareReply className="w-3 h-3 text-[#EA580C]" />
                      Reply: {rule.replyCommentText.slice(0, 60)}
                    </span>
                  )}
                  {rule.sendDmText && (
                    <span className="inline-flex items-center gap-1">
                      <Send className="w-3 h-3 text-[#EA580C]" />
                      DM: {rule.sendDmText.slice(0, 60)}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggle(rule)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                    rule.enabled
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-stone-200 bg-stone-100 text-stone-600"
                  }`}
                >
                  {rule.enabled ? "Active" : "Paused"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(rule.id)}
                  aria-label="Delete automation rule"
                  className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

