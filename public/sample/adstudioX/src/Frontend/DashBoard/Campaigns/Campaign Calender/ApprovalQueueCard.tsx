"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import type {
  PostApprovalRecord,
  WorkspaceTeamMember,
} from "@/Backend/Publisher/approvals";

export default function ApprovalQueueCard(): React.ReactElement {
  const [approvals, setApprovals] = useState<PostApprovalRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<WorkspaceTeamMember[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [role, setRole] = useState<string>("editor");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showSubmit, setShowSubmit] = useState(false);
  const [title, setTitle] = useState("");
  const [contentPreview, setContentPreview] = useState("");
  const [channel, setChannel] = useState<"facebook" | "instagram" | "linkedin" | "multi">("multi");
  const [scheduledFor, setScheduledFor] = useState("");

  const loadApprovals = useCallback(async () => {
    try {
      const res = await fetch("/api/publisher/approvals", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        role?: string;
        canApprove?: boolean;
        approvals?: PostApprovalRecord[];
        teamMembers?: WorkspaceTeamMember[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to load approval queue.");
        return;
      }
      setError(null);
      setRole(data.role || "editor");
      setCanApprove(Boolean(data.canApprove));
      setApprovals(data.approvals || []);
      setTeamMembers(data.teamMembers || []);
    } catch {
      setError("Network error loading approval queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/publisher/approvals", { cache: "no-store" })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }: { ok: boolean; data: { ok?: boolean; role?: string; canApprove?: boolean; approvals?: PostApprovalRecord[]; teamMembers?: WorkspaceTeamMember[]; error?: string } }) => {
        if (!active) return;
        if (!ok || !data.ok) {
          setError(data.error || "Failed to load approval queue.");
          return;
        }
        setError(null);
        setRole(data.role || "editor");
        setCanApprove(Boolean(data.canApprove));
        setApprovals(data.approvals || []);
        setTeamMembers(data.teamMembers || []);
      })
      .catch(() => {
        if (active) setError("Network error loading approval queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusyId("submit");
    setError(null);
    try {
      const res = await fetch("/api/publisher/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          targetType: "scheduled_post",
          targetId: crypto.randomUUID(),
          title: title.trim(),
          contentPreview: contentPreview.trim(),
          channel,
          scheduledFor: scheduledFor || null,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to submit for approval.");
        return;
      }
      setTitle("");
      setContentPreview("");
      setScheduledFor("");
      setShowSubmit(false);
      await loadApprovals();
    } catch {
      setError("Network error submitting approval.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReview = async (
    id: string,
    decision: "approved" | "changes_requested"
  ) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch("/api/publisher/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          id,
          decision,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Failed to update approval.");
        return;
      }
      await loadApprovals();
    } catch {
      setError("Network error reviewing approval.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-orange-200/80 bg-[#FFFBF7] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-[#EA580C]">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#141210]">
                Shared Calendar &amp; Approval Workflow
              </h3>
              <span className="rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C] capitalize">
                Role: {role}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 flex items-center gap-1.5 mt-0.5">
              <Users className="w-3 h-3 text-[#EA580C]" />
              <span>
                {teamMembers.length > 0
                  ? `Shared with ${teamMembers.length} workspace member(s)`
                  : "Workspace-scoped approval queue (Editors submit · Owners/Admins approve)"}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowSubmit((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-orange-200 px-3 py-1.5 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showSubmit ? "Close" : "Submit for Approval"}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {showSubmit && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl border border-orange-200 bg-white p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post / Campaign title"
              className="rounded-lg border border-orange-200 px-3 py-2"
            />
            <select
              value={channel}
              onChange={(e) =>
                setChannel(
                  e.target.value as "facebook" | "instagram" | "linkedin" | "multi"
                )
              }
              className="rounded-lg border border-orange-200 px-3 py-2 bg-white"
            >
              <option value="multi">Cross-Channel (Meta + LinkedIn)</option>
              <option value="facebook">Facebook</option>
              <option value="instagram">Instagram</option>
              <option value="linkedin">LinkedIn</option>
            </select>
            <input
              type="date"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="rounded-lg border border-orange-200 px-3 py-2"
            />
          </div>
          <textarea
            rows={2}
            value={contentPreview}
            onChange={(e) => setContentPreview(e.target.value)}
            placeholder="Caption / copy preview for reviewer..."
            className="w-full rounded-lg border border-orange-200 px-3 py-2"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyId === "submit"}
              className="rounded-xl bg-[#EA580C] px-4 py-2 font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {busyId === "submit" ? "Submitting..." : "Submit for Review"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
          <span>Loading approvals...</span>
        </div>
      ) : approvals.length === 0 ? (
        <p className="text-xs text-stone-500">
          No posts awaiting approval yet.
        </p>
      ) : (
        <div className="space-y-2">
          {approvals.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-orange-100 bg-white px-4 py-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[#141210]">{item.title}</span>
                  <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C] uppercase">
                    {item.channel}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.status === "approved"
                        ? "bg-emerald-50 text-emerald-700"
                        : item.status === "changes_requested"
                          ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {item.status === "approved"
                      ? "Approved"
                      : item.status === "changes_requested"
                        ? "Changes Requested"
                        : "Pending Approval"}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 truncate">
                  By {item.submittedByName}
                  {item.scheduledFor ? ` · Target: ${item.scheduledFor}` : ""}
                  {item.contentPreview ? ` · "${item.contentPreview}"` : ""}
                </p>
              </div>

              {canApprove && item.status === "pending_approval" && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleReview(item.id, "approved")}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void handleReview(item.id, "changes_requested")
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Request Changes</span>
                  </button>
                </div>
              )}

              {!canApprove && item.status === "pending_approval" && (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  Awaiting Admin/Owner
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

