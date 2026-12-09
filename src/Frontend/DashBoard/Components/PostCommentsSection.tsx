"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CornerDownRight,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { SerializedInboxMessage } from "@/Backend/Meta/inbox";

interface PostCommentsSectionProps {
  connectionId: string;
  postId: string;
  platform: "instagram" | "facebook";
  accountName: string;
  onCommentsCountChange?: (newCount: number) => void;
}

function formatCommentTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}

function initialsOf(name: string): string {
  const clean = name.replace(/^@/, "").trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return clean.slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function PostCommentsSection({
  connectionId,
  postId,
  platform,
  accountName,
  onCommentsCountChange,
}: PostCommentsSectionProps) {
  const [comments, setComments] = useState<SerializedInboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [replyTarget, setReplyTarget] = useState<SerializedInboxMessage | null>(null);
  const [draftText, setDraftText] = useState("");
  const [posting, setPosting] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchComments = useCallback(
    async (opts?: { sync?: boolean; silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const syncFlag = opts?.sync !== false ? "1" : "0";
        const res = await fetch(
          `/api/integrations/meta/posts/comments?connectionId=${encodeURIComponent(
            connectionId
          )}&postId=${encodeURIComponent(postId)}&sync=${syncFlag}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          comments?: SerializedInboxMessage[];
          warning?: string | null;
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(data.error || "Unable to load comments.");
          return;
        }
        const list = data.comments || [];
        setComments(list);
        setWarning(data.warning || null);
        setErrorMsg(null);
        if (onCommentsCountChange) {
          onCommentsCountChange(list.length);
        }
        window.dispatchEvent(new Event("adstudiox:inbox-changed"));
      } catch {
        setErrorMsg("Network error loading post comments.");
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [connectionId, postId, onCommentsCountChange]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setReplyTarget(null);
      setConfirmDeleteId(null);
      setDraftText("");
      void fetchComments({ sync: true });
    });
    return () => {
      active = false;
    };
  }, [fetchComments]);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed || posting) return;

    setPosting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/integrations/meta/posts/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectionId,
          postId,
          text: trimmed,
          replyToCommentId: replyTarget?.externalMessageId,
        }),
      });
      const data = (await res.json()) as {
        comment?: SerializedInboxMessage;
        error?: string;
      };
      if (!res.ok || !data.comment) {
        setErrorMsg(data.error || "Failed to post comment.");
        return;
      }

      if (replyTarget) {
        setExpandedParents((prev) => ({
          ...prev,
          [replyTarget.externalMessageId]: true,
        }));
      }
      setDraftText("");
      setReplyTarget(null);
      await fetchComments({ sync: false, silent: true });
    } catch {
      setErrorMsg("Network error posting comment.");
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteComment = async (messageId: string) => {
    setDeletingId(messageId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/integrations/meta/posts/comments?messageId=${encodeURIComponent(
          messageId
        )}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to delete comment.");
        return;
      }
      setConfirmDeleteId(null);
      await fetchComments({ sync: false, silent: true });
    } catch {
      setErrorMsg("Network error deleting comment.");
    } finally {
      setDeletingId(null);
    }
  };

  const topLevelComments = comments.filter((c) => !c.parentExternalId);
  const repliesByParent = comments.reduce<Record<string, SerializedInboxMessage[]>>(
    (acc, c) => {
      if (c.parentExternalId) {
        if (!acc[c.parentExternalId]) acc[c.parentExternalId] = [];
        acc[c.parentExternalId].push(c);
      }
      return acc;
    },
    {}
  );

  return (
    <div className="border-t border-orange-100 pt-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-3.5 h-3.5 text-[#EA580C]" />
          <h3 className="text-xs font-semibold text-[#141210]">
            Comments ({comments.length})
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void fetchComments({ sync: true })}
          disabled={loading}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-[#EA580C] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          <span>Sync Comments</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {warning && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
          {warning}
        </div>
      )}

      {/* Scrollable Comment List matching IG/FB layout */}
      <div className="max-h-60 overflow-y-auto pr-1 space-y-3">
        {loading && comments.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-stone-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            <span>Loading {platform === "instagram" ? "Instagram" : "Facebook"} comments...</span>
          </div>
        ) : topLevelComments.length === 0 ? (
          <div className="py-6 text-center rounded-xl bg-[#FFFBF7] border border-orange-100 text-xs text-stone-400">
            No comments on this post yet.
          </div>
        ) : (
          topLevelComments.map((comment) => {
            const replies = repliesByParent[comment.externalMessageId] || [];
            const isExpanded = Boolean(expandedParents[comment.externalMessageId]);
            return (
              <div key={comment.id} className="space-y-2">
                <div className="flex items-start gap-2.5 group">
                  {comment.senderAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={comment.senderAvatarUrl}
                      alt={comment.senderName}
                      className="w-7 h-7 rounded-full object-cover border border-orange-200/70 shrink-0 mt-0.5"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#FFF3E8] border border-orange-200/80 text-[#EA580C] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {initialsOf(comment.senderName)}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="text-xs leading-snug text-[#141210] break-words">
                      <span className="font-semibold mr-1.5">
                        {comment.senderUsername
                          ? comment.senderUsername
                          : comment.senderName}
                      </span>
                      <span className="text-stone-800">{comment.text}</span>
                    </div>

                    <div className="flex items-center flex-wrap gap-3 mt-1 text-[11px] text-stone-400">
                      <span>{formatCommentTime(comment.sentAt)}</span>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(comment)}
                        className="font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
                      >
                        Reply
                      </button>

                      {confirmDeleteId === comment.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === comment.id}
                            onClick={() => void handleDeleteComment(comment.id)}
                            className="text-red-600 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === comment.id
                              ? "Deleting..."
                              : "Confirm Delete"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-stone-400 hover:text-stone-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(comment.id)}
                          className="inline-flex items-center gap-1 text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>

                    {/* Toggle View Replies like real IG/FB */}
                    {replies.length > 0 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedParents((prev) => ({
                              ...prev,
                              [comment.externalMessageId]: !isExpanded,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 hover:text-[#EA580C] cursor-pointer"
                        >
                          <span className="w-4 h-px bg-stone-300 inline-block" />
                          <span>
                            {isExpanded
                              ? "Hide replies"
                              : `View replies (${replies.length})`}
                          </span>
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-2 pl-3 border-l border-orange-200/80">
                            {replies.map((rep) => (
                              <div key={rep.id} className="flex items-start gap-2">
                                {rep.senderAvatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={rep.senderAvatarUrl}
                                    alt={rep.senderName}
                                    className="w-5 h-5 rounded-full object-cover shrink-0 mt-0.5"
                                  />
                                ) : (
                                  <div className="w-5 h-5 rounded-full bg-orange-100 text-[#EA580C] text-[9px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                    {initialsOf(rep.senderName)}
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="text-[11px] leading-snug text-[#141210] break-words">
                                    <span className="font-semibold mr-1.5">
                                      {rep.senderUsername || rep.senderName}
                                    </span>
                                    <span className="text-stone-700">{rep.text}</span>
                                  </div>
                                  <div className="flex items-center gap-2.5 mt-0.5 text-[10px] text-stone-400">
                                    <span>{formatCommentTime(rep.sentAt)}</span>
                                    {confirmDeleteId === rep.id ? (
                                      <span className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={deletingId === rep.id}
                                          onClick={() => void handleDeleteComment(rep.id)}
                                          className="text-red-600 font-semibold cursor-pointer"
                                        >
                                          Confirm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="text-stone-400 cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(rep.id)}
                                        className="hover:text-red-600 cursor-pointer"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Comment / Reply Input matching Screenshot 3 */}
      <form onSubmit={handleSubmitComment} className="space-y-1.5 pt-1">
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#FFF9F4] border border-orange-200/80 text-[11px]">
            <span className="flex items-center gap-1.5 text-stone-600 truncate">
              <CornerDownRight className="w-3 h-3 text-[#EA580C] shrink-0" />
              <span className="truncate">
                Replying to{" "}
                <strong className="text-[#141210]">
                  {replyTarget.senderUsername
                    ? `@${replyTarget.senderUsername}`
                    : replyTarget.senderName}
                </strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="text-stone-400 hover:text-[#141210] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-xl bg-[#FFFBF7] border border-orange-200/85 focus-within:border-[#EA580C] px-3 py-1.5">
          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            disabled={posting}
            placeholder={
              replyTarget
                ? `Reply to ${replyTarget.senderUsername || replyTarget.senderName}...`
                : `Comment as ${accountName}...`
            }
            className="flex-1 bg-transparent text-xs text-[#141210] placeholder:text-stone-400 outline-none"
          />
          <button
            type="submit"
            disabled={posting || !draftText.trim()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:text-[#c2410c] disabled:opacity-40 cursor-pointer shrink-0"
          >
            {posting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Post</span>
          </button>
        </div>
      </form>
    </div>
  );
}

