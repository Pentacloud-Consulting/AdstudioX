"use client";

import React, { useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Repeat2,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import type { FeedPostItem } from "@/Backend/lib/linkedin/feed-utils";
import type {
  LinkedInReactionType,
  PostShareAnalytics,
} from "@/Backend/lib/linkedin/community";
import EmojiPickerButton from "./EmojiPickerButton";

export const LINKEDIN_PAGE_REACTION_OPTIONS: Array<{
  type: Exclude<LinkedInReactionType, "MAYBE">;
  emoji: string;
  label: string;
}> = [
  { type: "LIKE", emoji: "👍", label: "Like" },
  { type: "PRAISE", emoji: "👏", label: "Celebrate" },
  { type: "APPRECIATION", emoji: "🫶", label: "Support" },
  { type: "EMPATHY", emoji: "❤️", label: "Love" },
  { type: "INTEREST", emoji: "💡", label: "Insightful" },
  { type: "ENTERTAINMENT", emoji: "😄", label: "Funny" },
];

export interface DrawerCommentItem {
  commentUrn: string;
  createdAt: string | null;
  text: string;
  authorUrn: string;
  likeCount: number | null;
  authorName?: string;
  authorType?: "organization" | "person" | "unknown";
  isOwnPage?: boolean;
}

const REACTION_META: Array<{
  type: LinkedInReactionType;
  emoji: string;
  label: string;
}> = [
  { type: "LIKE", emoji: "👍", label: "Like" },
  { type: "EMPATHY", emoji: "❤️", label: "Love" },
  { type: "PRAISE", emoji: "👏", label: "Celebrate" },
  { type: "APPRECIATION", emoji: "🫶", label: "Support" },
  { type: "INTEREST", emoji: "💡", label: "Insightful" },
  { type: "ENTERTAINMENT", emoji: "😄", label: "Funny" },
  { type: "MAYBE", emoji: "🤔", label: "Curious" },
];

export function renderReactionBadges(
  counts: FeedPostItem["counts"] | null | undefined
): React.ReactNode {
  if (!counts) return <span>Counts not loaded yet</span>;
  if (counts.readable === false) {
    return <span>Reactions unavailable with current permissions</span>;
  }
  const byType = counts.reactionsByType ?? {};
  const activeIcons = REACTION_META.filter((r) => (byType[r.type] ?? 0) > 0)
    .sort((a, b) => (byType[b.type] ?? 0) - (byType[a.type] ?? 0))
    .slice(0, 3);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1">
        {activeIcons.length > 0 ? (
          <span className="inline-flex items-center -space-x-0.5">
            {activeIcons.map((r) => (
              <span key={r.type} title={`${r.label}: ${byType[r.type]}`}>
                {r.emoji}
              </span>
            ))}
          </span>
        ) : (
          <span>👍</span>
        )}
        <strong>{counts.reactionCount}</strong>{" "}
        <span className="text-stone-400">
          {counts.reactionCount === 1 ? "reaction" : "reactions"}
        </span>
      </span>
      <span>·</span>
      <span>
        <strong>{counts.commentCount}</strong>{" "}
        <span className="text-stone-400">
          {counts.commentCount === 1 ? "comment" : "comments"}
        </span>
      </span>
    </span>
  );
}

interface LinkedInPostDetailDrawerProps {
  post: FeedPostItem | null;
  organizationId?: string;
  authorName: string;
  authorAvatar: React.ReactNode;
  isMemberMode: boolean;
  imageUrlCache: Record<string, string>;
  renderFormattedText: (text: string) => React.ReactNode;
  comments: DrawerCommentItem[];
  commentsLoading: boolean;
  commentsHasMore?: boolean;
  commentsError: string | null;
  postAnalytics?: PostShareAnalytics | null;
  postAnalyticsLoading?: boolean;
  activeReaction?: string | null;
  actionBusy: boolean;
  onClose: () => void;
  onRefreshPost: (postUrn: string) => Promise<void>;
  onSaveEdit: (postUrn: string, text: string) => Promise<void>;
  onPublishDraft: (postUrn: string) => Promise<void>;
  onDeletePost: (postUrn: string) => Promise<void>;
  onReactToPost?: (postUrn: string, reactionType: string) => Promise<void>;
  onRemovePostReaction?: (postUrn: string) => Promise<void>;
  onRepost?: (postUrn: string, commentary: string) => Promise<void>;
  onToggleCommentsState?: (
    postUrn: string,
    state: "OPEN" | "CLOSED"
  ) => Promise<void>;
  onCopyLink?: (postUrn: string) => void;
  onLoadMoreComments?: () => Promise<void>;
  onSubmitComment: (
    postUrn: string,
    text: string,
    parentCommentUrn?: string | null
  ) => Promise<boolean>;
  onEditComment?: (commentUrn: string, text: string) => Promise<boolean>;
  onLikeComment: (commentUrn: string) => Promise<void>;
  onDeleteComment: (commentUrn: string) => Promise<void>;
}

export default function LinkedInPostDetailDrawer({
  post,
  organizationId,
  authorName,
  authorAvatar,
  isMemberMode,
  imageUrlCache,
  renderFormattedText,
  comments,
  commentsLoading,
  commentsHasMore = false,
  commentsError,
  postAnalytics = null,
  postAnalyticsLoading = false,
  activeReaction = null,
  actionBusy,
  onClose,
  onRefreshPost,
  onSaveEdit,
  onPublishDraft,
  onDeletePost,
  onReactToPost,
  onRemovePostReaction,
  onRepost,
  onToggleCommentsState,
  onCopyLink,
  onLoadMoreComments,
  onSubmitComment,
  onEditComment,
  onLikeComment,
  onDeleteComment,
}: LinkedInPostDetailDrawerProps) {
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [replyTargetUrn, setReplyTargetUrn] = useState<string | null>(null);
  const [editingCommentUrn, setEditingCommentUrn] = useState<string | null>(
    null
  );
  const [editingCommentText, setEditingCommentText] = useState("");
  const [showRepostBox, setShowRepostBox] = useState(false);
  const [repostThoughts, setRepostThoughts] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [sentimentDays, setSentimentDays] = useState<7 | 30 | 90>(30);
  const [sentimentLoading, setSentimentLoading] = useState(false);
  const [sentimentState, setSentimentState] = useState<{
    postUrn: string;
    data: {
      positive: number;
      neutral: number;
      negative: number;
      total: number;
      reactionCounts: Record<string, number>;
      totalReactions: number;
      overallMood: "Mostly positive" | "Mixed" | "Mostly negative" | "Not enough data";
      windowDays: 7 | 30 | 90;
    } | null;
    error: string | null;
  }>({ postUrn: "", data: null, error: null });

  const handleClose = () => {
    setEditing(false);
    setEditDraft("");
    setConfirmDelete(false);
    setCommentText("");
    setReplyTargetUrn(null);
    setEditingCommentUrn(null);
    setEditingCommentText("");
    setShowRepostBox(false);
    setRepostThoughts("");
    setSentimentState({ postUrn: "", data: null, error: null });
    onClose();
  };

  const handleAnalyzeSentiment = async () => {
    if (!post || !organizationId || sentimentLoading) return;
    setSentimentLoading(true);
    setSentimentState({ postUrn: post.postUrn, data: null, error: null });
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/sentiment?organizationId=${encodeURIComponent(
          organizationId
        )}&postUrn=${encodeURIComponent(post.postUrn)}&days=${sentimentDays}`,
        { cache: "no-store" }
      );
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        sentiment?: {
          positive: number;
          neutral: number;
          negative: number;
          total: number;
          reactionCounts: Record<string, number>;
          totalReactions: number;
          overallMood: "Mostly positive" | "Mixed" | "Mostly negative" | "Not enough data";
          windowDays: 7 | 30 | 90;
        };
      };
      if (!res.ok || !payload.ok || !payload.sentiment) {
        setSentimentState({
          postUrn: post.postUrn,
          data: null,
          error:
            payload.error || "Unable to analyze sentiment right now.",
        });
        return;
      }
      setSentimentState({
        postUrn: post.postUrn,
        data: payload.sentiment,
        error: null,
      });
    } catch {
      setSentimentState({
        postUrn: post.postUrn,
        data: null,
        error: "Unable to analyze sentiment right now.",
      });
    } finally {
      setSentimentLoading(false);
    }
  };

  useEffect(() => {
    if (!post) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditing(false);
        setEditDraft("");
        setConfirmDelete(false);
        setCommentText("");
        setReplyTargetUrn(null);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [post, onClose]);

  if (!post) return null;

  const isDraft = post.lifecycleState.toUpperCase() === "DRAFT";
  const fullText = post.text || post.textPreview;
  const byType = post.counts?.reactionsByType ?? {};

  const handleSendComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed || commentSubmitting) return;
    setCommentSubmitting(true);
    try {
      const ok = await onSubmitComment(post.postUrn, trimmed, replyTargetUrn);
      if (ok) {
        setCommentText("");
        setReplyTargetUrn(null);
      }
    } finally {
      setCommentSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={handleClose}
      />

      {/* Slide-over panel */}
      <div className="relative z-10 w-full sm:max-w-xl h-full bg-white border-l border-orange-200 shadow-2xl flex flex-col text-xs">
        {/* Header */}
        <div className="px-5 py-4 border-b border-orange-100 flex items-center justify-between gap-3 bg-[#FFFBF7]">
          <div className="flex items-center gap-2.5 min-w-0">
            {authorAvatar}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-semibold text-sm text-[#141210] truncate">
                  {authorName}
                </p>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                    isDraft
                      ? "bg-amber-50 border-amber-200 text-amber-800"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  }`}
                >
                  {isDraft ? "Draft" : "Published"}
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                {post.createdAt
                  ? new Date(post.createdAt).toLocaleString()
                  : "Created in this session"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefreshPost(post.postUrn);
                } finally {
                  setRefreshing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#EA580C] ${
                  refreshing ? "animate-spin" : ""
                }`}
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close post details"
              className="w-8 h-8 rounded-lg bg-white border border-orange-200 flex items-center justify-center text-stone-500 hover:text-[#141210] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Post text or Edit form */}
          {editing ? (
            <div className="space-y-2.5 rounded-xl bg-[#FFFBF7] border border-orange-200 p-3.5">
              <textarea
                rows={5}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full rounded-xl bg-white border border-orange-200 p-3 text-xs text-[#141210] focus:outline-none focus:border-[#EA580C]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <EmojiPickerButton
                  compact
                  onSelect={(em) => setEditDraft((prev) => `${prev}${em}`)}
                  label="Add emoji to post"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actionBusy || !editDraft.trim()}
                    onClick={async () => {
                      await onSaveEdit(post.postUrn, editDraft);
                      setEditing(false);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Save changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-stone-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm leading-relaxed text-[#141210] whitespace-pre-wrap break-words">
              {fullText ? (
                renderFormattedText(fullText)
              ) : (
                <span className="text-stone-400">(No text)</span>
              )}
            </div>
          )}

          {/* Media */}
          {post.localImageUrls && post.localImageUrls.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5">
              {post.localImageUrls.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${src}-${i}`}
                  src={src}
                  alt={`Post image ${i + 1}`}
                  className="w-full max-h-72 object-cover rounded-xl border border-orange-100"
                />
              ))}
            </div>
          ) : post.imageUrns.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5">
              {post.imageUrns.map((urn, i) => {
                const url = imageUrlCache[urn];
                return url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={urn}
                    src={url}
                    alt={`Post image ${i + 1}`}
                    className="w-full max-h-72 object-cover rounded-xl border border-orange-100"
                  />
                ) : (
                  <div
                    key={urn}
                    className="rounded-xl bg-[#FFFBF7] border border-orange-100 px-3.5 py-2.5 text-stone-500 flex items-center gap-2"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                    <span>Loading image...</span>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Reaction breakdown + React as Page */}
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#141210]">
                Reactions &amp; engagement
              </span>
              {renderReactionBadges(post.counts)}
            </div>
            {post.counts && (
              <div className="flex flex-wrap gap-2">
                {REACTION_META.filter((r) => (byType[r.type] ?? 0) > 0).map(
                  (r) => (
                    <span
                      key={r.type}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-orange-100 text-[11px] font-medium text-[#141210]"
                    >
                      <span>{r.emoji}</span>
                      <span>{r.label}:</span>
                      <strong>{byType[r.type]}</strong>
                    </span>
                  )
                )}
              </div>
            )}
            {!isMemberMode && onReactToPost && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-orange-100">
                <span className="text-[11px] text-stone-500 mr-1">
                  React as page:
                </span>
                {LINKEDIN_PAGE_REACTION_OPTIONS.map((r) => (
                  <button
                    key={r.type}
                    type="button"
                    disabled={actionBusy}
                    title={r.label}
                    onClick={() => void onReactToPost(post.postUrn, r.type)}
                    className={`px-2 py-1 rounded-full border text-xs cursor-pointer transition-transform hover:scale-110 ${
                      activeReaction === r.type
                        ? "bg-orange-100 border-[#EA580C]"
                        : "bg-white border-orange-100"
                    }`}
                  >
                    {r.emoji}
                  </button>
                ))}
                {activeReaction && onRemovePostReaction && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void onRemovePostReaction(post.postUrn)}
                    className="ml-1 px-2 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-stone-600 hover:text-red-700 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Per-post organic analytics */}
          {!isMemberMode && (
            <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#141210]">
                  Post performance
                </span>
                {postAnalyticsLoading && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                )}
              </div>
              {postAnalytics ? (
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg bg-white border border-orange-100 p-2">
                    <span className="block text-[10px] text-stone-500">
                      Impressions
                    </span>
                    <strong className="text-xs text-[#141210]">
                      {postAnalytics.impressionCount.toLocaleString()}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white border border-orange-100 p-2">
                    <span className="block text-[10px] text-stone-500">
                      Reach
                    </span>
                    <strong className="text-xs text-[#141210]">
                      {postAnalytics.uniqueImpressionsCount.toLocaleString()}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white border border-orange-100 p-2">
                    <span className="block text-[10px] text-stone-500">
                      Clicks
                    </span>
                    <strong className="text-xs text-[#141210]">
                      {postAnalytics.clickCount.toLocaleString()}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white border border-orange-100 p-2">
                    <span className="block text-[10px] text-stone-500">
                      Shares
                    </span>
                    <strong className="text-xs text-[#141210]">
                      {postAnalytics.shareCount.toLocaleString()}
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-stone-500">
                  {postAnalyticsLoading
                    ? "Loading post analytics..."
                    : "Organic metrics appear here for published posts."}
                </p>
              )}
            </div>
          )}

          {!isMemberMode && !isDraft && organizationId && (
            <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#141210]">
                  Comment &amp; Reaction Sentiment
                </p>
                <div className="flex items-center gap-1.5">
                  {([7, 30, 90] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSentimentDays(opt)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                        sentimentDays === opt
                          ? "bg-[#EA580C] text-white border-[#EA580C]"
                          : "bg-white text-stone-600 border-orange-200"
                      }`}
                    >
                      {opt}d
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={sentimentLoading}
                    onClick={() => void handleAnalyzeSentiment()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#141210] hover:border-[#EA580C] disabled:opacity-50 cursor-pointer"
                  >
                    {sentimentLoading && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>Analyze sentiment</span>
                  </button>
                </div>
              </div>

              {sentimentState.postUrn === post.postUrn && sentimentState.error && (
                <p className="text-[11px] text-red-700" role="alert">
                  {sentimentState.error}
                </p>
              )}

              {sentimentState.postUrn === post.postUrn && sentimentState.data && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-stone-500">
                      Overall mood ({sentimentState.data.windowDays}d):
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                        sentimentState.data.overallMood === "Mostly positive"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : sentimentState.data.overallMood === "Mostly negative"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : sentimentState.data.overallMood === "Not enough data"
                              ? "bg-stone-50 text-stone-600 border-stone-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {sentimentState.data.overallMood}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-white border border-orange-100 px-2 py-1.5">
                      <p className="text-[10px] text-stone-500">Positive</p>
                      <p className="text-xs font-semibold text-emerald-700">
                        {sentimentState.data.positive}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-orange-100 px-2 py-1.5">
                      <p className="text-[10px] text-stone-500">Neutral</p>
                      <p className="text-xs font-semibold text-stone-700">
                        {sentimentState.data.neutral}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-orange-100 px-2 py-1.5">
                      <p className="text-[10px] text-stone-500">Negative</p>
                      <p className="text-xs font-semibold text-red-700">
                        {sentimentState.data.negative}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600">
                    <span className="text-stone-500">Reactions (all time):</span>
                    {sentimentState.data.totalReactions === 0 ? (
                      <span>0</span>
                    ) : (
                      Object.entries(sentimentState.data.reactionCounts).map(
                        ([type, count]) => {
                          const meta = REACTION_META.find(
                            (r) => r.type === type
                          );
                          return (
                            <span
                              key={type}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-orange-100"
                            >
                              <span>{meta?.emoji ?? "👍"}</span>
                              <span>{meta?.label ?? type}:</span>
                              <strong>{count}</strong>
                            </span>
                          );
                        }
                      )
                    )}
                  </div>
                </div>
              )}

              <p className="text-[10px] text-stone-400">
                Basic word-based analysis, English and Hinglish. May miss sarcasm.
              </p>
            </div>
          )}

          {/* Action bar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditDraft(fullText);
                setEditing(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
            >
              Edit
            </button>
            {isDraft && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void onPublishDraft(post.postUrn)}
                className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                Publish draft
              </button>
            )}
            {!isMemberMode && onRepost && !isDraft && (
              <button
                type="button"
                onClick={() => setShowRepostBox((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
              >
                <Repeat2 className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Repost</span>
              </button>
            )}
            {onCopyLink && (
              <button
                type="button"
                onClick={() => onCopyLink(post.postUrn)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy link</span>
              </button>
            )}
            <a
              href={`https://www.linkedin.com/feed/update/${encodeURIComponent(
                post.postUrn
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View on LinkedIn</span>
            </a>
            {!isMemberMode && onToggleCommentsState && !isDraft && (
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void onToggleCommentsState(post.postUrn, "CLOSED")}
                className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-stone-600 hover:border-[#EA580C] cursor-pointer"
              >
                Disable comments
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>

          {showRepostBox && onRepost && (
            <div className="rounded-xl bg-[#FFFBF7] border border-orange-200 p-3.5 space-y-2.5">
              <p className="font-semibold text-[#141210]">
                Repost to your Company Page
              </p>
              <textarea
                rows={2}
                value={repostThoughts}
                onChange={(e) => setRepostThoughts(e.target.value)}
                placeholder="Optional: add your thoughts..."
                className="w-full rounded-lg bg-white border border-orange-200 p-2.5 text-xs text-[#141210]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <EmojiPickerButton
                  compact
                  onSelect={(em) => setRepostThoughts((prev) => `${prev}${em}`)}
                  label="Add emoji"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={async () => {
                      await onRepost(post.postUrn, "");
                      setShowRepostBox(false);
                      setRepostThoughts("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] cursor-pointer"
                  >
                    Repost
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy || !repostThoughts.trim()}
                    onClick={async () => {
                      await onRepost(post.postUrn, repostThoughts);
                      setShowRepostBox(false);
                      setRepostThoughts("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Repost with thoughts
                  </button>
                </div>
              </div>
            </div>
          )}

          {confirmDelete && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-2">
              <p className="font-semibold text-red-800">
                Delete this post from LinkedIn permanently?
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={async () => {
                    await onDeletePost(post.postUrn);
                    handleClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Comments thread */}
          {!isMemberMode && (
            <div className="space-y-3 pt-2 border-t border-orange-100">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm text-[#141210]">
                  Comments
                </h3>
                {commentsLoading && (
                  <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                )}
              </div>

              {commentsError && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {commentsError}
                </p>
              )}

              {!commentsLoading && comments.length === 0 && !commentsError && (
                <p className="text-stone-500">No comments on this post yet.</p>
              )}

              <div className="space-y-2.5">
                {comments.map((c) => (
                  <div
                    key={c.commentUrn}
                    className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                      <span className="min-w-0 truncate">
                        <strong
                          className={`font-semibold ${
                            c.isOwnPage ? "text-[#EA580C]" : "text-[#141210]"
                          }`}
                          title={
                            c.authorType === "person"
                              ? "LinkedIn does not share members' names with Page management apps."
                              : undefined
                          }
                        >
                          {c.isOwnPage
                            ? `${authorName} (your Page)`
                            : c.authorName ?? "LinkedIn member"}
                        </strong>
                        {" · "}
                        {c.createdAt
                          ? new Date(c.createdAt).toLocaleString()
                          : "Comment"}
                      </span>
                      <span>
                        {c.likeCount !== null ? `👍 ${c.likeCount}` : "—"}
                      </span>
                    </div>
                    {editingCommentUrn === c.commentUrn ? (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={editingCommentText}
                          onChange={(e) =>
                            setEditingCommentText(e.target.value)
                          }
                          className="w-full rounded-lg bg-white border border-orange-200 p-2 text-xs text-[#141210]"
                        />
                        <div className="flex items-center justify-between">
                          <EmojiPickerButton
                            compact
                            onSelect={(em) =>
                              setEditingCommentText((prev) => `${prev}${em}`)
                            }
                            label="Add emoji"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                if (onEditComment) {
                                  const ok = await onEditComment(
                                    c.commentUrn,
                                    editingCommentText
                                  );
                                  if (ok) setEditingCommentUrn(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCommentUrn(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-stone-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#141210] whitespace-pre-wrap break-words">
                        {c.text}
                      </p>
                    )}
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void onLikeComment(c.commentUrn)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>Like</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTargetUrn(c.commentUrn)}
                        className="text-[11px] font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
                      >
                        Reply
                      </button>
                      {/* LinkedIn only lets a Page edit comments it wrote itself. */}
                      {onEditComment &&
                        (c.isOwnPage ||
                          (organizationId &&
                            c.authorUrn ===
                              `urn:li:organization:${organizationId}`)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentUrn(c.commentUrn);
                            setEditingCommentText(c.text);
                          }}
                          className="text-[11px] font-semibold text-stone-600 hover:text-[#EA580C] cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(c.commentUrn)}
                        className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {commentsHasMore && onLoadMoreComments && (
                <button
                  type="button"
                  disabled={commentsLoading}
                  onClick={() => void onLoadMoreComments()}
                  className="w-full py-2 rounded-lg bg-white border border-orange-200 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-60"
                >
                  Load more comments
                </button>
              )}

              {/* Add Comment / Reply with Emoji Picker */}
              <div className="rounded-xl bg-[#FFFBF7] border border-orange-200 p-3 space-y-2">
                {replyTargetUrn && (
                  <div className="flex items-center justify-between text-[11px] text-[#EA580C] font-semibold">
                    <span>Replying to comment</span>
                    <button
                      type="button"
                      onClick={() => setReplyTargetUrn(null)}
                      className="text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      Cancel reply
                    </button>
                  </div>
                )}
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    replyTargetUrn
                      ? "Write a reply..."
                      : "Write a comment as the page..."
                  }
                  className="w-full rounded-lg bg-white border border-orange-200 p-2.5 text-xs text-[#141210] focus:outline-none focus:border-[#EA580C]"
                />
                <div className="flex items-center justify-between">
                  <EmojiPickerButton
                    compact
                    onSelect={(em) => setCommentText((prev) => `${prev}${em}`)}
                    label="Add emoji to comment"
                  />
                  <button
                    type="button"
                    disabled={commentSubmitting || !commentText.trim()}
                    onClick={() => void handleSendComment()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3 h-3" />
                    <span>{replyTargetUrn ? "Reply" : "Comment"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
