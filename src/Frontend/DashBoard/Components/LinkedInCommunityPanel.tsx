"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AtSign,
  BarChart3,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  ListChecks,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  RefreshCw,
  Repeat2,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import {
  countPostsByStatus,
  type FeedPostItem,
  filterPostsByStatus,
  mergePostsByUrn,
  type PageFeedCacheEntry,
  type PostFeedFilter,
  prependSessionPostToCache,
  upsertPageFeedCache,
} from "@/Backend/lib/linkedin/feed-utils";
import type { PostShareAnalytics } from "@/Backend/lib/linkedin/community";
import type { PageSentimentSummary } from "@/Backend/lib/linkedin/sentiment";
import {
  filterMentionCandidates,
  formatOrganizationMentionToken,
  type MentionCandidate,
} from "@/Backend/lib/linkedin/mentions";
import EmojiPickerButton from "./EmojiPickerButton";
import LinkedInPostDetailDrawer, {
  LINKEDIN_PAGE_REACTION_OPTIONS,
  renderReactionBadges,
} from "./LinkedInPostDetailDrawer";
import MentionDropdown from "./MentionDropdown";

const LAZY_VISIBLE_CARD_LIMIT = 5;

function LazyVisibilityCard({
  onVisible,
  onClick,
  className,
  children,
}: {
  onVisible: () => void;
  onClick: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const firedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || firedRef.current || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !firedRef.current) {
          firedRef.current = true;
          onVisible();
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <div ref={ref} onClick={onClick} className={className}>
      {children}
    </div>
  );
}

export interface LinkedInPageItem {
  organizationId: string;
  urn: string;
  name: string;
  vanityName?: string | null;
  logoUrl?: string | null;
  role: string;
}

export interface CommunityUsageSnapshot {
  utcDate: string;
  callsToday: number;
  appCallsToday: number;
  memberCallsToday: number;
  callsSinceStart: number;
  dailyLimit: number;
  appDailyLimit: number;
  memberDailyLimit: number;
  effectiveLimit: number;
  warningThresholdPct: number;
  blockNonEssentialPct: number;
  warning: boolean;
  nonEssentialBlocked: boolean;
}

export interface LinkedInCommunityStatus {
  connected: boolean;
  status: string;
  pageCount: number;
  connectedByUserId?: string | null;
  connectedAt?: string | null;
  accessTokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  usage?: CommunityUsageSnapshot;
  pages: LinkedInPageItem[];
}

export interface LinkedInMemberStatus {
  connected: boolean;
  status: string;
  personUrn: string | null;
  connectedByUserId?: string | null;
  connectedAt?: string | null;
  accessTokenExpiresAt: string | null;
  hasRefreshToken: boolean;
}

interface Props {
  community: LinkedInCommunityStatus | null;
  member?: LinkedInMemberStatus | null;
  memberEnabled?: boolean;
  devMode?: boolean;
  canPublish?: boolean;
  canComment?: boolean;
  canConnect?: boolean;
  onRefreshStatus: () => Promise<void>;
  onGoToConnections: () => void;
}

interface CommentItem {
  commentUrn: string;
  createdAt: string | null;
  text: string;
  authorUrn: string;
  likeCount: number | null;
  authorName?: string;
  authorType?: "organization" | "person" | "unknown";
  isOwnPage?: boolean;
}

type PageSentimentData = PageSentimentSummary;

const PAGE_REACTION_LABELS: Record<string, { emoji: string; label: string }> = {
  LIKE: { emoji: "👍", label: "Like" },
  PRAISE: { emoji: "👏", label: "Celebrate" },
  APPRECIATION: { emoji: "🫶", label: "Support" },
  EMPATHY: { emoji: "❤️", label: "Love" },
  INTEREST: { emoji: "💡", label: "Insightful" },
  ENTERTAINMENT: { emoji: "😄", label: "Funny" },
};

function moodBadgeClass(mood: string): string {
  if (mood === "Mostly positive")
    return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (mood === "Mostly negative") return "bg-red-50 text-red-700 border-red-200";
  if (mood === "Not enough data")
    return "bg-stone-50 text-stone-600 border-stone-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

interface OrgAnalyticsData {
  totals: {
    followersGained: number;
    impressions: number;
    clicks: number;
    likes: number;
    comments: number;
    shares: number;
  };
  daily: Array<{
    date: string;
    followersGained: number;
    impressions: number;
    clicks: number;
    likes: number;
    comments: number;
    shares: number;
  }>;
}

const MAX_POST_CHARS = 3000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const EMOJI_PALETTE = [
  "😊",
  "👍",
  "🎉",
  "🚀",
  "💡",
  "🔥",
  "✅",
  "👏",
  "📈",
  "🤝",
  "❤️",
  "💬",
];

/** Local time when the daily LinkedIn usage counters reset (00:00 UTC). */
function nextUtcResetLabel(now: Date = new Date()): string {
  const reset = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  );
  return reset.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function mapCommunityError(code?: string, apiError?: string): string {
  switch (code) {
    case "unauthorized":
      return "Your AdStudioX sign-in has expired. Please sign in again.";
    case "forbidden":
      return "Your role in this workspace does not allow this action.";
    case "database_not_configured":
      return "AdStudioX cannot reach its database right now. Please try again shortly.";
    case "invalid_request":
      return apiError || "That request was not valid.";
    case "no_connection":
      return "LinkedIn Pages is not connected yet. Please connect it in the Connections tab.";
    case "missing_scope":
      return "LinkedIn Pages needs additional permissions. Please reconnect LinkedIn Pages in the Connections tab.";
    case "page_not_found":
      return "We could not find that Company Page. Please reconnect LinkedIn Pages.";
    case "rate_limited":
      return "LinkedIn is temporarily busy. Please try again in a few minutes.";
    case "usage_limit_reached":
      return `Today's LinkedIn request limit for this workspace is used up, so reading posts and analytics is paused. Publishing still works. Resets at ${nextUtcResetLabel()} (midnight UTC).`;
    case "feature_disabled":
      return "This feature is currently disabled.";
    case "linkedin_rejected":
      return apiError
        ? "LinkedIn could not complete that request. Please check your post and try again."
        : "LinkedIn could not complete that request.";
    default:
      return "Something went wrong while talking to LinkedIn. Please try again.";
  }
}

function renderFormattedCommentary(text: string): React.ReactNode {
  const tokenRe =
    /@\[([^\]]+)\]\((urn:li:(?:organization|person):[A-Za-z0-9_-]+)\)|\{hashtag\|[#＃]\|([A-Za-z0-9_]+)\}|(^|[\s])#([A-Za-z0-9_]+)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      nodes.push(
        <span
          key={`m-${keyIdx++}`}
          className="text-[#0A66C2] font-semibold"
          title={match[2]}
        >
          @{match[1]}
        </span>
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <span key={`ht-${keyIdx++}`} className="text-[#0A66C2] font-semibold">
          #{match[3]}
        </span>
      );
    } else {
      const leading = match[4] ?? "";
      const tag = match[5] ?? "";
      if (leading) nodes.push(leading);
      nodes.push(
        <span key={`h-${keyIdx++}`} className="text-[#0A66C2] font-semibold">
          #{tag}
        </span>
      );
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function PageAvatar({
  page,
  size = "md",
  fallbackInitials,
}: {
  page: LinkedInPageItem | null;
  size?: "sm" | "md";
  fallbackInitials?: string;
}) {
  const cls =
    size === "sm" ? "w-8 h-8 text-xs" : "w-10 h-10 text-sm";
  if (page?.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={page.logoUrl}
        alt={page.name}
        className={`${cls} rounded-full object-cover border border-orange-200 shrink-0`}
      />
    );
  }
  const initial = fallbackInitials || (page?.name?.trim()[0] || "L").toUpperCase();
  return (
    <div
      className={`${cls} rounded-full bg-gradient-to-br from-[#EA580C] to-[#F97316] text-white font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
}

export default function LinkedInCommunityPanel({
  community,
  member = null,
  memberEnabled = false,
  devMode = false,
  onRefreshStatus,
  onGoToConnections,
}: Props) {
  const pages = community?.pages ?? [];
  const memberConnected = Boolean(
    memberEnabled && member?.connected && member.personUrn
  );
  const [selectedOrgId, setSelectedOrgId] = useState<string>(
    pages[0]?.organizationId ?? (memberConnected ? "__profile__" : "")
  );

  const isMemberMode =
    memberConnected &&
    (selectedOrgId === "__profile__" || pages.length === 0);
  const activePage = isMemberMode
    ? null
    : pages.find((p) => p.organizationId === selectedOrgId) ?? pages[0] ?? null;
  const activeAuthorName = isMemberMode
    ? "My profile"
    : activePage?.name ?? "Company Page";

  // Composer state
  const [postText, setPostText] = useState("");
  const [toast, setToast] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [sessionMentions, setSessionMentions] = useState<MentionCandidate[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStartIdx, setMentionStartIdx] = useState<number>(-1);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [localPreviews, setLocalPreviews] = useState<string[]>([]);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [postSuccess, setPostSuccess] = useState<{
    postUrn: string;
    status: string;
  } | null>(null);

  // Feed state (React state only, no auto-polling)
  const [sessionPosts, setSessionPosts] = useState<FeedPostItem[]>([]);
  const [sessionMemberPosts, setSessionMemberPosts] = useState<FeedPostItem[]>([]);
  const [pageFeedCache, setPageFeedCache] = useState<
    Record<string, PageFeedCacheEntry>
  >({});
  const [feedFilter, setFeedFilter] = useState<PostFeedFilter>("ALL");
  const feedAutoLoadAttempted = useRef<Set<string>>(new Set());
  const activeOrgIdRef = useRef<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [expandedUrns, setExpandedUrns] = useState<Record<string, boolean>>({});
  const [imageUrlCache, setImageUrlCache] = useState<Record<string, string>>(
    {}
  );
  const [loadingImageUrn, setLoadingImageUrn] = useState<string | null>(null);
  const [editingUrn, setEditingUrn] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [confirmDeleteUrn, setConfirmDeleteUrn] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Composer extra options (Link/Article, Poll, Disable reshares)
  const [showArticleBox, setShowArticleBox] = useState(false);
  const [articleUrl, setArticleUrl] = useState("");
  const [articleTitle, setArticleTitle] = useState("");
  const [showPollBox, setShowPollBox] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptionsText, setPollOptionsText] = useState("");
  const [disableReshare, setDisableReshare] = useState(false);

  // Card action bars (reactions, repost, "..." menu, lazy visibility cap)
  const [reactionPickerUrn, setReactionPickerUrn] = useState<string | null>(
    null
  );
  const [activeReactions, setActiveReactions] = useState<
    Record<string, string>
  >({});
  const [repostUrn, setRepostUrn] = useState<string | null>(null);
  const [repostThoughts, setRepostThoughts] = useState("");
  const [cardMenuUrn, setCardMenuUrn] = useState<string | null>(null);
  const lazyTriggeredUrnsRef = useRef<Set<string>>(new Set());

  // Comments & post analytics drawer state (cleared on close)
  const [detailPostUrn, setDetailPostUrn] = useState<string | null>(null);
  const [commentsPostUrn, setCommentsPostUrn] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsStart, setCommentsStart] = useState(0);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [postAnalyticsMap, setPostAnalyticsMap] = useState<
    Record<string, PostShareAnalytics>
  >({});
  const [postAnalyticsLoading, setPostAnalyticsLoading] = useState(false);

  // Analytics state
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30 | 90>(7);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [pageSentimentLoading, setPageSentimentLoading] = useState(false);
  const [pageSentiment, setPageSentiment] = useState<{
    organizationId: string;
    data: PageSentimentData | null;
    error: string | null;
  }>({ organizationId: "", data: null, error: null });
  const [analyticsData, setAnalyticsData] = useState<OrgAnalyticsData | null>(
    null
  );

  // Revoke object URLs when localPreviews change or unmount
  useEffect(() => {
    return () => {
      for (const u of localPreviews) {
        URL.revokeObjectURL(u);
      }
    };
  }, [localPreviews]);

  const handleSelectImages = (files: File[]) => {
    for (const u of localPreviews) URL.revokeObjectURL(u);
    setImageFiles(files);
    setLocalPreviews(files.map((f) => URL.createObjectURL(f)));
  };

  const clearComposerMedia = () => {
    for (const u of localPreviews) URL.revokeObjectURL(u);
    setImageFiles([]);
    setLocalPreviews([]);
  };

  const submitPost = async (asDraft: boolean, bypassConfirm = false) => {
    if (!isMemberMode && !activePage) return;
    if (isMemberMode && !member?.personUrn) return;
    setPostError(null);
    setPostSuccess(null);

    const trimmed = postText.trim();
    if (!trimmed) {
      setPostError("Post text is required.");
      return;
    }
    if (trimmed.length > MAX_POST_CHARS) {
      setPostError(`Post text exceeds ${MAX_POST_CHARS} characters.`);
      return;
    }
    if (imageFiles.some((f) => f.size > MAX_IMAGE_BYTES)) {
      setPostError("Each image must be 8 MB or smaller.");
      return;
    }
    if (showArticleBox && articleUrl.trim() && !articleTitle.trim()) {
      setPostError("Add a link title. LinkedIn requires a title for link posts.");
      return;
    }

    if (!asDraft && !bypassConfirm) {
      setConfirmPublish(true);
      return;
    }

    setPosting(true);
    setConfirmPublish(false);

    try {
      const form = new FormData();
      if (isMemberMode && member?.personUrn) {
        form.append("authorUrn", member.personUrn);
      } else if (activePage) {
        form.append("organizationId", activePage.organizationId);
      }
      form.append("commentary", trimmed);
      form.append("asDraft", String(asDraft));
      if (disableReshare) {
        form.append("isReshareDisabledByAuthor", "true");
      }
      if (showArticleBox && articleUrl.trim()) {
        form.append("articleSource", articleUrl.trim());
        if (articleTitle.trim()) {
          form.append("articleTitle", articleTitle.trim());
        }
      }
      if (showPollBox && pollQuestion.trim()) {
        form.append("pollQuestion", pollQuestion.trim());
        form.append("pollOptions", pollOptionsText);
      }
      for (const f of imageFiles) {
        form.append("images", f);
      }

      const res = await fetch("/api/integrations/linkedin/community/posts", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        postUrn?: string;
        status?: string;
        code?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.postUrn) {
        setPostError(mapCommunityError(data.code, data.error));
        return;
      }

      const status = data.status || (asDraft ? "DRAFT" : "PUBLISHED");
      setPostSuccess({ postUrn: data.postUrn, status });

      // Keep local preview URLs for this session card (detached from composer clear)
      const persistedLocalPreviews = imageFiles.map((f) =>
        URL.createObjectURL(f)
      );

      const createdItem: FeedPostItem = {
        postUrn: data.postUrn,
        createdAt: new Date().toISOString(),
        lifecycleState: status,
        text: trimmed,
        textPreview: trimmed.slice(0, 140),
        imageUrns: [],
        localImageUrls: persistedLocalPreviews,
        counts: null,
      };
      if (isMemberMode) {
        setSessionMemberPosts((prev) => [createdItem, ...prev]);
      } else {
        setSessionPosts((prev) => [createdItem, ...prev]);
        if (activePage) {
          setPageFeedCache((prev) =>
            prependSessionPostToCache(prev, activePage.organizationId, createdItem)
          );
        }
      }

      setPostText("");
      setArticleUrl("");
      setArticleTitle("");
      setShowArticleBox(false);
      setPollQuestion("");
      setPollOptionsText("");
      setShowPollBox(false);
      setDisableReshare(false);
      clearComposerMedia();
      void onRefreshStatus();
    } catch {
      setPostError("Network error while creating post.");
    } finally {
      setPosting(false);
    }
  };

  useEffect(() => {
    activeOrgIdRef.current = activePage?.organizationId ?? null;
  }, [activePage?.organizationId]);

  useEffect(() => {
    if (!community?.connected || isMemberMode || !activePage) return;
    const orgId = activePage.organizationId;
    if (pageFeedCache[orgId]?.loaded) return;
    // Auto-load each Page's feed at most once per visit. After a failure (expired sign-in,
    // usage limit), wait for the user to press refresh instead of re-fetching every time
    // the connection status re-renders, which used up the LinkedIn daily quota.
    // The request is never cancelled (it has already cost a LinkedIn call); its result is
    // stored per Page, and its error is shown only if that Page is still selected.
    if (feedAutoLoadAttempted.current.has(orgId)) return;
    feedAutoLoadAttempted.current.add(orgId);
    (async () => {
      try {
        const res = await fetch(
          `/api/integrations/linkedin/community/posts?organizationId=${encodeURIComponent(
            orgId
          )}&start=0&count=5`
        );
        const data = (await res.json()) as {
          ok?: boolean;
          posts?: FeedPostItem[];
          code?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          if (activeOrgIdRef.current === orgId) {
            setFeedError(mapCommunityError(data.code, data.error));
          }
          return;
        }
        const nextPosts = Array.isArray(data.posts) ? data.posts : [];
        setPageFeedCache((prev) =>
          upsertPageFeedCache(prev, orgId, nextPosts, 0, 5, false)
        );
      } catch {
        if (activeOrgIdRef.current === orgId) {
          setFeedError("Network error while loading posts.");
        }
      }
    })();
  }, [community?.connected, isMemberMode, activePage, pageFeedCache]);

  const loadFeed = async (start: number, append: boolean) => {
    if (!activePage) return;
    const orgId = activePage.organizationId;
    setFeedLoading(true);
    setFeedError(null);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/posts?organizationId=${encodeURIComponent(
          orgId
        )}&start=${start}&count=5`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        posts?: FeedPostItem[];
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedError(mapCommunityError(data.code, data.error));
        return;
      }
      const nextPosts = Array.isArray(data.posts) ? data.posts : [];
      setPageFeedCache((prev) =>
        upsertPageFeedCache(prev, orgId, nextPosts, start, 5, append)
      );
      void onRefreshStatus();
    } catch {
      setFeedError("Network error while loading posts.");
    } finally {
      setFeedLoading(false);
    }
  };

  const handleLoadImageForPost = async (post: FeedPostItem) => {
    if (!activePage || post.imageUrns.length === 0) return;
    const firstUrn = post.imageUrns[0];
    if (imageUrlCache[firstUrn]) return;
    setLoadingImageUrn(post.postUrn);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/images?organizationId=${encodeURIComponent(
          activePage.organizationId
        )}&imageUrn=${encodeURIComponent(firstUrn)}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        downloadUrl?: string | null;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedError(mapCommunityError(data.code, data.error));
        return;
      }
      if (data.downloadUrl) {
        setImageUrlCache((prev) => ({
          ...prev,
          [firstUrn]: data.downloadUrl!,
        }));
      }
      void onRefreshStatus();
    } catch {
      setFeedError("Network error while loading post image.");
    } finally {
      setLoadingImageUrn(null);
    }
  };

  const handleLoadCounts = async (postUrn: string) => {
    if (!activePage) return;
    const orgId = activePage.organizationId;
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/posts/metadata?organizationId=${encodeURIComponent(
          orgId
        )}&postUrn=${encodeURIComponent(postUrn)}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        counts?: FeedPostItem["counts"];
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.counts) {
        const updateUnreadable = (list: FeedPostItem[]) =>
          list.map((p) =>
            p.postUrn === postUrn && p.counts === null
              ? {
                  ...p,
                  counts: {
                    likeCount: 0,
                    commentCount: 0,
                    reactionCount: 0,
                    readable: false,
                  },
                }
              : p
          );
        setSessionPosts(updateUnreadable);
        setPageFeedCache((prev) => {
          const entry = prev[orgId];
          if (!entry) return prev;
          return {
            ...prev,
            [orgId]: { ...entry, posts: updateUnreadable(entry.posts) },
          };
        });
        return;
      }
      const updateCounts = (list: FeedPostItem[]) =>
        list.map((p) =>
          p.postUrn === postUrn ? { ...p, counts: data.counts! } : p
        );
      setSessionPosts(updateCounts);
      setPageFeedCache((prev) => {
        const entry = prev[orgId];
        if (!entry) return prev;
        return {
          ...prev,
          [orgId]: { ...entry, posts: updateCounts(entry.posts) },
        };
      });
      void onRefreshStatus();
    } catch {
      setToast({ type: "error", text: "Could not load post counts." });
    }
  };

  const handleLazyVisibleCard = (post: FeedPostItem) => {
    if (isMemberMode || !activePage) return;
    if (lazyTriggeredUrnsRef.current.has(post.postUrn)) return;
    if (lazyTriggeredUrnsRef.current.size >= LAZY_VISIBLE_CARD_LIMIT) return;
    lazyTriggeredUrnsRef.current.add(post.postUrn);
    if (post.counts === null) {
      void handleLoadCounts(post.postUrn);
    }
    if (post.imageUrns.length > 0 && !imageUrlCache[post.imageUrns[0]]) {
      void handleLoadImageForPost(post);
    }
  };

  const handlePatchPost = async (
    postUrn: string,
    patch: {
      commentary?: string;
      lifecycleState?: "PUBLISHED";
      commentsState?: "OPEN" | "CLOSED";
    }
  ) => {
    if (!isMemberMode && !activePage) return;
    if (isMemberMode && !member?.personUrn) return;
    setActionBusy(true);
    setFeedError(null);
    try {
      const res = await fetch("/api/integrations/linkedin/community/posts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isMemberMode && member?.personUrn
            ? { authorUrn: member.personUrn }
            : { organizationId: activePage?.organizationId }),
          postUrn,
          ...patch,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const msg = mapCommunityError(data.code, data.error);
        setFeedError(msg);
        setToast({ type: "error", text: msg });
        return;
      }
      if (patch.commentsState) {
        setToast({
          type: "success",
          text:
            patch.commentsState === "CLOSED"
              ? "Comments disabled on this post."
              : "Comments enabled on this post.",
        });
      }
      const applyLocal = (list: FeedPostItem[]) =>
        list.map((p) =>
          p.postUrn === postUrn
            ? {
                ...p,
                ...(patch.commentary !== undefined
                  ? {
                      text: patch.commentary,
                      textPreview: patch.commentary.slice(0, 140),
                    }
                  : {}),
                ...(patch.lifecycleState
                  ? { lifecycleState: patch.lifecycleState }
                  : {}),
              }
            : p
        );
      setSessionPosts(applyLocal);
      setSessionMemberPosts(applyLocal);
      if (activePage) {
        setPageFeedCache((prev) => {
          const entry = prev[activePage.organizationId];
          if (!entry) return prev;
          return {
            ...prev,
            [activePage.organizationId]: {
              ...entry,
              posts: applyLocal(entry.posts),
            },
          };
        });
      }
      setEditingUrn(null);
      setEditingText("");
      void onRefreshStatus();
    } catch {
      setFeedError("Network error while updating post.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeletePost = async (postUrn: string) => {
    if (!isMemberMode && !activePage) return;
    if (isMemberMode && !member?.personUrn) return;
    setActionBusy(true);
    setFeedError(null);
    try {
      const targetQuery =
        isMemberMode && member?.personUrn
          ? `authorUrn=${encodeURIComponent(member.personUrn)}`
          : `organizationId=${encodeURIComponent(
              activePage?.organizationId ?? ""
            )}`;
      const res = await fetch(
        `/api/integrations/linkedin/community/posts?${targetQuery}&postUrn=${encodeURIComponent(
          postUrn
        )}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedError(mapCommunityError(data.code, data.error));
        return;
      }
      setSessionPosts((prev) => prev.filter((p) => p.postUrn !== postUrn));
      setSessionMemberPosts((prev) => prev.filter((p) => p.postUrn !== postUrn));
      if (activePage) {
        setPageFeedCache((prev) => {
          const entry = prev[activePage.organizationId];
          if (!entry) return prev;
          return {
            ...prev,
            [activePage.organizationId]: {
              ...entry,
              posts: entry.posts.filter((p) => p.postUrn !== postUrn),
            },
          };
        });
      }
      setConfirmDeleteUrn(null);
      void onRefreshStatus();
    } catch {
      setFeedError("Network error while deleting post.");
    } finally {
      setActionBusy(false);
    }
  };

  const loadCommentsForPost = async (
    postUrn: string,
    start = 0,
    append = false
  ) => {
    if (!activePage) return;
    setCommentsPostUrn(postUrn);
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/comments?organizationId=${encodeURIComponent(
          activePage.organizationId
        )}&postUrn=${encodeURIComponent(postUrn)}&start=${start}&count=15`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        comments?: CommentItem[];
        paging?: { start: number; count: number; total: number | null };
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setCommentsError(mapCommunityError(data.code, data.error));
        return;
      }
      const nextList = Array.isArray(data.comments) ? data.comments : [];
      setComments((prev) => (append ? [...prev, ...nextList] : nextList));
      setCommentsStart(start);
      setCommentsHasMore(nextList.length >= 15);
      void onRefreshStatus();
    } catch {
      setCommentsError("Network error while loading comments.");
    } finally {
      setCommentsLoading(false);
    }
  };

  const closeDetailDrawer = () => {
    setDetailPostUrn(null);
    setCommentsPostUrn(null);
    setComments([]);
    setCommentsStart(0);
    setCommentsHasMore(false);
    setCommentsError(null);
  };

  const openPostDetail = async (post: FeedPostItem) => {
    setDetailPostUrn(post.postUrn);
    if (!isMemberMode && activePage) {
      const tasks: Array<Promise<void>> = [
        handleLoadCounts(post.postUrn),
        loadCommentsForPost(post.postUrn, 0, false),
      ];
      if (!postAnalyticsMap[post.postUrn] && post.lifecycleState === "PUBLISHED") {
        setPostAnalyticsLoading(true);
        tasks.push(
          (async () => {
            try {
              const res = await fetch(
                `/api/integrations/linkedin/community/analytics?organizationId=${encodeURIComponent(
                  activePage.organizationId
                )}&postUrn=${encodeURIComponent(post.postUrn)}`
              );
              const data = (await res.json()) as {
                ok?: boolean;
                postAnalytics?: PostShareAnalytics;
              };
              if (res.ok && data.ok && data.postAnalytics) {
                setPostAnalyticsMap((prev) => ({
                  ...prev,
                  [post.postUrn]: data.postAnalytics!,
                }));
              }
            } finally {
              setPostAnalyticsLoading(false);
            }
          })()
        );
      }
      for (const urn of post.imageUrns) {
        if (!imageUrlCache[urn]) {
          tasks.push(
            (async () => {
              const res = await fetch(
                `/api/integrations/linkedin/community/images?organizationId=${encodeURIComponent(
                  activePage.organizationId
                )}&imageUrn=${encodeURIComponent(urn)}`
              );
              const data = (await res.json()) as {
                ok?: boolean;
                downloadUrl?: string | null;
              };
              if (res.ok && data.ok && data.downloadUrl) {
                setImageUrlCache((prev) => ({
                  ...prev,
                  [urn]: data.downloadUrl!,
                }));
              }
            })()
          );
        }
      }
      await Promise.allSettled(tasks);
    }
  };

  const handleReactToPost = async (postUrn: string, reactionType: string) => {
    if (!activePage) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/integrations/linkedin/community/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: activePage.organizationId,
          targetUrn: postUrn,
          reactionType,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
      if (!res.ok || !data.ok) {
        setToast({ type: "error", text: mapCommunityError(data.code, data.error) });
        return;
      }
      setActiveReactions((prev) => ({ ...prev, [postUrn]: reactionType }));
      setReactionPickerUrn(null);
      void handleLoadCounts(postUrn);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemovePostReaction = async (postUrn: string) => {
    if (!activePage) return;
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/reactions?organizationId=${encodeURIComponent(
          activePage.organizationId
        )}&targetUrn=${encodeURIComponent(postUrn)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
      if (!res.ok || !data.ok) {
        setToast({ type: "error", text: mapCommunityError(data.code, data.error) });
        return;
      }
      setActiveReactions((prev) => {
        const next = { ...prev };
        delete next[postUrn];
        return next;
      });
      void handleLoadCounts(postUrn);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRepost = async (parentUrn: string, commentary: string) => {
    if (!activePage) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/integrations/linkedin/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: activePage.organizationId,
          commentary,
          asDraft: false,
          reshareParentUrn: parentUrn,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        postUrn?: string;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.postUrn) {
        setToast({ type: "error", text: mapCommunityError(data.code, data.error) });
        return;
      }
      const createdItem: FeedPostItem = {
        postUrn: data.postUrn,
        createdAt: new Date().toISOString(),
        lifecycleState: "PUBLISHED",
        text: commentary.trim(),
        textPreview: commentary.trim().slice(0, 140),
        imageUrns: [],
        reshareParentUrn: parentUrn,
        counts: null,
      };
      setSessionPosts((prev) => [createdItem, ...prev]);
      setPageFeedCache((prev) =>
        prependSessionPostToCache(prev, activePage.organizationId, createdItem)
      );
      setRepostUrn(null);
      setRepostThoughts("");
      setToast({ type: "success", text: "Reposted to your Company Page." });
      void onRefreshStatus();
    } finally {
      setActionBusy(false);
    }
  };

  const handleCopyLink = (postUrn: string) => {
    const url = `https://www.linkedin.com/feed/update/${encodeURIComponent(
      postUrn
    )}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
      setToast({ type: "success", text: "Post link copied to clipboard." });
    }
  };

  const handleEditComment = async (
    commentUrn: string,
    text: string
  ): Promise<boolean> => {
    if (!activePage || !commentsPostUrn || !text.trim()) return false;
    const parts = commentUrn.split(",");
    const commentId =
      parts.length > 1 ? parts[parts.length - 1].replace(/\)$/, "") : commentUrn;
    const res = await fetch("/api/integrations/linkedin/community/comments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId: activePage.organizationId,
        postUrn: commentsPostUrn,
        commentId,
        text: text.trim(),
      }),
    });
    const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
    if (!res.ok || !data.ok) {
      setToast({ type: "error", text: mapCommunityError(data.code, data.error) });
      return false;
    }
    await loadCommentsForPost(commentsPostUrn, 0, false);
    return true;
  };

  const handleDrawerSubmitComment = async (
    postUrn: string,
    text: string,
    parentCommentUrn?: string | null
  ): Promise<boolean> => {
    if (!activePage || !text.trim()) return false;
    setCommentsError(null);
    try {
      const res = await fetch("/api/integrations/linkedin/community/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: activePage.organizationId,
          postUrn,
          text: text.trim(),
          ...(parentCommentUrn ? { parentCommentUrn } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const msg = mapCommunityError(data.code, data.error);
        setCommentsError(msg);
        setToast({ type: "error", text: msg });
        return false;
      }
      await loadCommentsForPost(postUrn);
      return true;
    } catch {
      setCommentsError("Network error while posting comment.");
      return false;
    }
  };

  const handleLikeComment = async (commentUrn: string) => {
    if (!activePage || !detailPostUrn) return;
    try {
      const res = await fetch("/api/integrations/linkedin/community/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: activePage.organizationId,
          targetUrn: commentUrn,
          reactionType: "LIKE",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setToast({
          type: "error",
          text: mapCommunityError(data.code, data.error),
        });
        return;
      }
      await loadCommentsForPost(detailPostUrn);
    } catch {
      setToast({ type: "error", text: "Could not like that comment." });
    }
  };

  const handleDeleteComment = async (commentUrn: string) => {
    if (!activePage || !commentsPostUrn) return;
    const parts = commentUrn.split(",");
    const commentId =
      parts.length > 1 ? parts[parts.length - 1].replace(/\)$/, "") : commentUrn;
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/comments?organizationId=${encodeURIComponent(
          activePage.organizationId
        )}&postUrn=${encodeURIComponent(
          commentsPostUrn
        )}&commentId=${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setCommentsError(mapCommunityError(data.code, data.error));
        return;
      }
      await loadCommentsForPost(commentsPostUrn);
    } catch {
      setCommentsError("Network error while deleting comment.");
    }
  };

  const loadAnalytics = async (days: 7 | 30 | 90) => {
    if (!activePage) return;
    setAnalyticsDays(days);
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/analytics?organizationId=${encodeURIComponent(
          activePage.organizationId
        )}&days=${days}`
      );
      const data = (await res.json()) as Partial<OrgAnalyticsData> & {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.totals || !Array.isArray(data.daily)) {
        setAnalyticsData(null);
        setAnalyticsError(mapCommunityError(data.code, data.error));
        return;
      }
      setAnalyticsData({ totals: data.totals, daily: data.daily });
      void onRefreshStatus();
    } catch {
      setAnalyticsData(null);
      setAnalyticsError("Network error while loading page analytics.");
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadPageSentiment = async (days: 7 | 30 | 90) => {
    if (!activePage || pageSentimentLoading) return;
    const orgId = activePage.organizationId;
    setPageSentimentLoading(true);
    setPageSentiment({ organizationId: orgId, data: null, error: null });
    try {
      const res = await fetch(
        `/api/integrations/linkedin/community/sentiment/organization?organizationId=${encodeURIComponent(
          orgId
        )}&days=${days}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        sentiment?: PageSentimentData;
      };
      if (!res.ok || !data.ok || !data.sentiment) {
        setPageSentiment({
          organizationId: orgId,
          data: null,
          error: mapCommunityError(data.code, data.error),
        });
        return;
      }
      setPageSentiment({ organizationId: orgId, data: data.sentiment, error: null });
      void onRefreshStatus();
    } catch {
      setPageSentiment({
        organizationId: orgId,
        data: null,
        error: "Network error while analyzing Page sentiment.",
      });
    } finally {
      setPageSentimentLoading(false);
    }
  };

  const usage = community?.usage;
  const activeCache = activePage
    ? pageFeedCache[activePage.organizationId]
    : undefined;
  const fetchedPosts = activeCache?.posts ?? [];
  const feedLoadedOnce = Boolean(activeCache?.loaded);
  const isInitialAutoLoading =
    !isMemberMode && Boolean(activePage) && !feedLoadedOnce && !feedError;
  const mergedPosts = isMemberMode
    ? sessionMemberPosts
    : mergePostsByUrn(sessionPosts, fetchedPosts);
  const counts = countPostsByStatus(mergedPosts);
  const visiblePosts = filterPostsByStatus(mergedPosts, feedFilter);
  const detailPost =
    mergedPosts.find((p) => p.postUrn === detailPostUrn) ?? null;

  const mentionCandidates: MentionCandidate[] = [
    ...pages.map((p) => ({
      organizationId: p.organizationId,
      urn: p.urn,
      name: p.name,
      vanityName: p.vanityName ?? null,
      logoUrl: p.logoUrl ?? null,
      source: "managed" as const,
    })),
    ...sessionMentions,
  ];
  const filteredMentions =
    mentionQuery !== null
      ? filterMentionCandidates(mentionCandidates, mentionQuery)
      : [];

  const insertMentionCandidate = (candidate: MentionCandidate) => {
    const token = formatOrganizationMentionToken(
      candidate.name,
      candidate.organizationId
    );
    setSessionMentions((prev) =>
      prev.some((m) => m.urn === candidate.urn)
        ? prev
        : [{ ...candidate, source: "session" }, ...prev]
    );
    if (mentionStartIdx >= 0 && mentionQuery !== null) {
      const before = postText.slice(0, mentionStartIdx);
      const after = postText.slice(
        mentionStartIdx + 1 + mentionQuery.length
      );
      setPostText(`${before}${token}${after.startsWith(" ") ? "" : " "}${after}`);
    } else {
      setPostText((prev) =>
        prev && !/\s$/.test(prev) ? `${prev} ${token} ` : `${prev}${token} `
      );
    }
    setMentionQuery(null);
    setMentionStartIdx(-1);
    setMentionActiveIdx(0);
  };

  if ((!community?.connected || pages.length === 0) && !memberConnected) {
    return (
      <div className="space-y-4">
        {devMode && usage && (
          <details className="rounded-xl border border-orange-100 bg-[#FFFBF7] px-3.5 py-2 text-xs text-stone-600">
            <summary className="cursor-pointer font-semibold">
              Developer info
            </summary>
            <div className="mt-2 space-y-1">
              <span>
                API calls today:{" "}
                <strong>
                  {usage.memberCallsToday} / {usage.effectiveLimit}
                </strong>
                {usage.appCallsToday > 0 && (
                  <>
                    {" "}
                    · App total:{" "}
                    <strong>
                      {usage.appCallsToday} / {usage.appDailyLimit}
                    </strong>
                  </>
                )}
              </span>
              <p className="text-[11px] opacity-80">
                Estimate only — resets when the server restarts.
              </p>
            </div>
          </details>
        )}
        <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#141210]">
            {community?.connected
              ? "No Company Pages found on this LinkedIn account."
              : "LinkedIn Pages is not connected yet."}
          </p>
          <p className="text-xs text-stone-500">
            Connect LinkedIn in the Connections tab to publish posts, manage comments, and view page analytics.
          </p>
          <button
            type="button"
            onClick={onGoToConnections}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
          >
            Go to Connections
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-3 shadow-sm ${
            toast.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {devMode && usage && (
        <details className="rounded-xl border border-orange-100 bg-[#FFFBF7] px-3.5 py-2 text-xs text-stone-600">
          <summary className="cursor-pointer font-semibold">
            Developer info (API calls: {usage.memberCallsToday} /{" "}
            {usage.effectiveLimit})
          </summary>
          <div className="mt-2 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                API calls today:{" "}
                <strong>
                  {usage.memberCallsToday} / {usage.effectiveLimit}
                </strong>
                {usage.appCallsToday > 0 && (
                  <>
                    {" "}
                    · App total:{" "}
                    <strong>
                      {usage.appCallsToday} / {usage.appDailyLimit}
                    </strong>
                  </>
                )}
              </span>
              {usage.nonEssentialBlocked ? (
                <span className="font-semibold text-red-700">
                  95% limit reached — non-essential reads paused
                </span>
              ) : usage.warning ? (
                <span className="font-semibold text-amber-800">
                  Warning: above {usage.warningThresholdPct}% of daily limit
                </span>
              ) : null}
            </div>
            <p className="text-[11px] opacity-80">
              Estimate only — resets when the server restarts. LinkedIn Developer Portal usage figures are authoritative.
            </p>
          </div>
        </details>
      )}

      {/* COMPOSER + LIVE PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Start a post Composer */}
        <div className="lg:col-span-7 rounded-2xl bg-[#FFFBF7] border border-orange-200 p-5 space-y-4 text-xs">
          <div className="flex items-center gap-3">
            <PageAvatar
              page={activePage}
              fallbackInitials={isMemberMode ? "ME" : undefined}
            />
            <div className="flex-1 min-w-0">
              <label
                htmlFor="linkedin-post-as"
                className="block text-[11px] font-semibold text-stone-500 mb-1"
              >
                Post as
              </label>
              <select
                id="linkedin-post-as"
                value={
                  isMemberMode ? "__profile__" : activePage?.organizationId ?? ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedOrgId(val);
                  setShowAnalytics(false);
                  setFeedError(null);
                }}
                className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs font-semibold text-[#141210]"
              >
                {pages.map((p) => (
                  <option key={p.organizationId} value={p.organizationId}>
                    {p.name}
                  </option>
                ))}
                {memberConnected && (
                  <option value="__profile__">My profile (Personal)</option>
                )}
              </select>
            </div>
          </div>

          <div className="relative">
            <textarea
              rows={5}
              value={postText}
              disabled={posting}
              onChange={(e) => {
                const val = e.target.value;
                setPostText(val);
                if (confirmPublish) setConfirmPublish(false);
                const cursor = e.target.selectionStart ?? val.length;
                const beforeCursor = val.slice(0, cursor);
                const atMatch = beforeCursor.match(/(?:^|\s)@([^\s]*)$/);
                if (atMatch) {
                  const atPos = beforeCursor.lastIndexOf("@");
                  setMentionStartIdx(atPos);
                  setMentionQuery(atMatch[1] ?? "");
                  setMentionActiveIdx(0);
                } else {
                  setMentionQuery(null);
                  setMentionStartIdx(-1);
                }
              }}
              onKeyDown={(e) => {
                if (mentionQuery === null) return;
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMentionQuery(null);
                  setMentionStartIdx(-1);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  if (filteredMentions.length > 0) {
                    setMentionActiveIdx(
                      (i) => (i + 1) % filteredMentions.length
                    );
                  }
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  if (filteredMentions.length > 0) {
                    setMentionActiveIdx(
                      (i) =>
                        (i - 1 + filteredMentions.length) %
                        filteredMentions.length
                    );
                  }
                } else if (e.key === "Enter" && filteredMentions.length > 0) {
                  e.preventDefault();
                  insertMentionCandidate(
                    filteredMentions[mentionActiveIdx] ?? filteredMentions[0]
                  );
                }
              }}
              placeholder="What do you want to talk about? Type @ to mention a company page"
              className="w-full rounded-xl bg-white border border-orange-200 px-3.5 py-3 text-xs text-[#141210] focus:outline-none focus:border-[#EA580C]"
            />
            {mentionQuery !== null && (
              <MentionDropdown
                query={mentionQuery}
                candidates={mentionCandidates}
                activeIndex={mentionActiveIdx}
                onSelect={insertMentionCandidate}
                onLookupResolved={(c) => {
                  setSessionMentions((prev) =>
                    prev.some((m) => m.urn === c.urn) ? prev : [c, ...prev]
                  );
                }}
                onClose={() => {
                  setMentionQuery(null);
                  setMentionStartIdx(-1);
                }}
              />
            )}
            <div className="flex items-center justify-between text-[11px] text-stone-500 mt-1 gap-2">
              <span>
                Emojis and line breaks are preserved. #hashtags become clickable on LinkedIn.
              </span>
              <span
                className={`shrink-0 ${
                  postText.length > MAX_POST_CHARS
                    ? "text-red-600 font-semibold"
                    : ""
                }`}
              >
                {postText.length} / {MAX_POST_CHARS}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <EmojiPickerButton
                disabled={posting}
                onSelect={(em) => setPostText((prev) => `${prev}${em}`)}
              />

              <button
                type="button"
                onClick={() => {
                  if (mentionQuery !== null) {
                    setMentionQuery(null);
                    setMentionStartIdx(-1);
                  } else {
                    const next =
                      postText && !/\s$/.test(postText)
                        ? `${postText} @`
                        : `${postText}@`;
                    setPostText(next);
                    setMentionStartIdx(next.length - 1);
                    setMentionQuery("");
                    setMentionActiveIdx(0);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
              >
                <AtSign className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Mention</span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>
                  {imageFiles.length > 0
                    ? `${imageFiles.length} image(s)`
                    : "Add image(s)"}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectImages(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>

              {imageFiles.length > 0 && (
                <button
                  type="button"
                  onClick={clearComposerMedia}
                  className="text-[11px] font-semibold text-stone-500 hover:text-red-700 cursor-pointer"
                >
                  Clear images
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowArticleBox((v) => !v);
                  setShowPollBox(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-semibold cursor-pointer ${
                  showArticleBox
                    ? "bg-orange-50 border-[#EA580C] text-[#EA580C]"
                    : "bg-white border-orange-200 text-[#141210] hover:border-[#EA580C]"
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Link</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowPollBox((v) => !v);
                  setShowArticleBox(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-semibold cursor-pointer ${
                  showPollBox
                    ? "bg-orange-50 border-[#EA580C] text-[#EA580C]"
                    : "bg-white border-orange-200 text-[#141210] hover:border-[#EA580C]"
                }`}
              >
                <ListChecks className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Poll</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={disableReshare}
                  onChange={(e) => setDisableReshare(e.target.checked)}
                  className="rounded border-orange-300 text-[#EA580C]"
                />
                <span>Disable reshares</span>
              </label>
              <button
                type="button"
                disabled={posting}
                onClick={() => void submitPost(true)}
                className="px-4 py-2 rounded-xl bg-white border border-orange-300 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-60"
              >
                {posting ? "Saving..." : "Save as draft"}
              </button>
              <button
                type="button"
                disabled={posting}
                onClick={() => void submitPost(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Publish</span>
              </button>
            </div>
          </div>

          {showArticleBox && (
            <div className="rounded-xl bg-white border border-orange-200 p-3 space-y-2">
              <input
                type="url"
                value={articleUrl}
                onChange={(e) => setArticleUrl(e.target.value)}
                placeholder="Article URL (https://...)"
                className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={articleTitle}
                onChange={(e) => setArticleTitle(e.target.value)}
                placeholder="Link title (required)"
                className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 text-xs"
              />
            </div>
          )}

          {showPollBox && (
            <div className="rounded-xl bg-white border border-orange-200 p-3 space-y-2">
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Poll question (max 140 chars)"
                className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={pollOptionsText}
                onChange={(e) => setPollOptionsText(e.target.value)}
                placeholder="2 to 4 options, comma separated (e.g. Yes, No, Maybe)"
                className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 px-3 py-1.5 text-xs"
              />
            </div>
          )}

          {confirmPublish && (
            <div className="rounded-xl bg-white border border-orange-300 p-3.5 space-y-2.5">
              <p className="font-semibold text-[#141210]">
                {isMemberMode
                  ? "This will post publicly on your personal profile. Continue?"
                  : "This will publish to the page's followers. Continue?"}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={posting}
                  onClick={() => void submitPost(false, true)}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer"
                >
                  Confirm &amp; Publish
                </button>
                <button
                  type="button"
                  disabled={posting}
                  onClick={() => setConfirmPublish(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-stone-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {postError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700">
              {postError}
            </div>
          )}

          {postSuccess && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-emerald-900">
              Post created ({postSuccess.status}):{" "}
              <strong>{postSuccess.postUrn}</strong>
            </div>
          )}
        </div>

        {/* Right: LIVE PREVIEW Card */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-orange-200 p-5 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                Live Preview
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[10px] font-semibold text-[#EA580C]">
                Draft default
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <PageAvatar
                page={activePage}
                size="sm"
                fallbackInitials={isMemberMode ? "ME" : undefined}
              />
              <div>
                <p className="font-semibold text-[#141210]">
                  {activeAuthorName}
                </p>
                <p className="text-[11px] text-stone-500">Just now · Public</p>
              </div>
            </div>

            <div className="text-xs text-[#141210] whitespace-pre-wrap break-words">
              {postText.trim() ? (
                <>
                  <span>
                    {renderFormattedCommentary(
                      previewExpanded || postText.length <= 180
                        ? postText
                        : `${postText.slice(0, 180)}...`
                    )}
                  </span>
                  {postText.length > 180 && (
                    <button
                      type="button"
                      onClick={() => setPreviewExpanded((v) => !v)}
                      className="ml-1.5 font-semibold text-stone-500 hover:text-[#EA580C] cursor-pointer"
                    >
                      {previewExpanded ? "see less" : "see more"}
                    </button>
                  )}
                </>
              ) : (
                <span className="text-stone-400">
                  Your post preview will appear here as you type...
                </span>
              )}
            </div>

            {localPreviews.length > 0 && (
              <div
                className={`grid gap-2 ${
                  localPreviews.length > 1 ? "grid-cols-2" : "grid-cols-1"
                }`}
              >
                {localPreviews.map((src, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${src}-${idx}`}
                    src={src}
                    alt={`Preview ${idx + 1}`}
                    className="w-full max-h-44 object-cover rounded-xl border border-orange-100"
                  />
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-orange-100 grid grid-cols-4 gap-2 text-[11px] text-stone-400">
            <span className="inline-flex items-center justify-center gap-1 py-1">
              <ThumbsUp className="w-3.5 h-3.5" /> Like
            </span>
            <span className="inline-flex items-center justify-center gap-1 py-1">
              <MessageSquare className="w-3.5 h-3.5" /> Comment
            </span>
            <span className="inline-flex items-center justify-center gap-1 py-1">
              <Repeat2 className="w-3.5 h-3.5" /> Repost
            </span>
            <span className="inline-flex items-center justify-center gap-1 py-1">
              <Send className="w-3.5 h-3.5" /> Send
            </span>
          </div>
        </div>
      </div>

      {/* FEED + ANALYTICS CONTROLS */}
      <div className="rounded-2xl bg-white border border-orange-200 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-orange-100">
          <div className="flex flex-wrap items-center gap-3">
            {(
              [
                ["ALL", `All (${counts.all})`],
                ["PUBLISHED", `Published (${counts.published})`],
                ["DRAFT", `Drafts (${counts.draft})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFeedFilter(key)}
                className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
                  feedFilter === key
                    ? "bg-[#EA580C] text-white"
                    : "bg-[#FFFBF7] border border-orange-200 text-stone-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {isMemberMode ? (
            <p className="text-[11px] text-stone-500">
              Only posts created in this session appear here.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={feedLoading || isInitialAutoLoading}
                onClick={() => void loadFeed(0, false)}
                title="Refresh posts"
                aria-label="Refresh posts"
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-orange-200 text-[#EA580C] hover:border-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    feedLoading || isInitialAutoLoading ? "animate-spin" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !showAnalytics;
                  setShowAnalytics(next);
                  if (next && !analyticsData) {
                    void loadAnalytics(7);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>{showAnalytics ? "Hide analytics" : "Page analytics"}</span>
              </button>
            </div>
          )}
        </div>

        {/* Analytics Drawer */}
        {showAnalytics && (
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <strong className="text-[#141210]">
                Organic Page Analytics · {activePage?.name}
              </strong>
              <div className="flex items-center gap-3">
                {([7, 30, 90] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={analyticsLoading}
                    onClick={() => void loadAnalytics(d)}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      analyticsDays === d
                        ? "bg-[#EA580C] text-white"
                        : "bg-white border border-orange-200 text-stone-600"
                    }`}
                  >
                    Last {d} days
                  </button>
                ))}
              </div>
            </div>

            {analyticsLoading && (
              <div className="flex items-center gap-2 text-stone-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                <span>Loading organization analytics...</span>
              </div>
            )}

            {analyticsError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700">
                {analyticsError}
              </div>
            )}

            {!analyticsLoading && !analyticsError && analyticsData && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-white border border-orange-100 p-3">
                    <span className="text-stone-500 block">Followers Gained</span>
                    <strong className="text-base text-[#141210]">
                      {analyticsData.totals.followersGained.toLocaleString()}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-white border border-orange-100 p-3">
                    <span className="text-stone-500 block">Impressions</span>
                    <strong className="text-base text-[#141210]">
                      {analyticsData.totals.impressions.toLocaleString()}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-white border border-orange-100 p-3">
                    <span className="text-stone-500 block">Clicks</span>
                    <strong className="text-base text-[#141210]">
                      {analyticsData.totals.clicks.toLocaleString()}
                    </strong>
                  </div>
                </div>
                {analyticsData.daily.length === 0 ? (
                  <p className="text-stone-500 bg-white rounded-xl border border-orange-100 px-4 py-3">
                    No data in this period.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-orange-100 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFF9F4] text-stone-500 border-b border-orange-100">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Date</th>
                          <th className="px-3 py-2 font-semibold">Followers</th>
                          <th className="px-3 py-2 font-semibold">Impressions</th>
                          <th className="px-3 py-2 font-semibold">Clicks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-orange-50">
                        {analyticsData.daily.map((r) => (
                          <tr key={r.date}>
                            <td className="px-3 py-2 font-medium">{r.date}</td>
                            <td className="px-3 py-2">{r.followersGained}</td>
                            <td className="px-3 py-2">{r.impressions}</td>
                            <td className="px-3 py-2">{r.clicks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Company Page comment & reaction sentiment (on demand: ~2 API calls per post) */}
            {activePage && (
              <div className="rounded-xl bg-white border border-orange-100 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#141210]">
                      Page Comment &amp; Reaction Sentiment
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Across posts published in the last {analyticsDays} days (newest 20).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={pageSentimentLoading}
                    onClick={() => void loadPageSentiment(analyticsDays)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-orange-200 text-xs font-semibold text-[#141210] hover:border-[#EA580C] disabled:opacity-50 cursor-pointer"
                  >
                    {pageSentimentLoading && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                    )}
                    <span>
                      {pageSentimentLoading
                        ? "Analyzing posts..."
                        : "Analyze Page sentiment"}
                    </span>
                  </button>
                </div>

                {pageSentiment.organizationId === activePage.organizationId &&
                  pageSentiment.error && (
                    <p className="text-xs text-red-700" role="alert">
                      {pageSentiment.error}
                    </p>
                  )}

                {pageSentiment.organizationId === activePage.organizationId &&
                  pageSentiment.data &&
                  (() => {
                    const s = pageSentiment.data;
                    return (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-stone-500">
                            Overall mood ({s.windowDays}d) · {s.postsAnalyzed} of{" "}
                            {s.postsInWindow} posts · {s.total} comments
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${moodBadgeClass(
                              s.overallMood
                            )}`}
                          >
                            {s.overallMood}
                          </span>
                        </div>

                        {s.partialReason === "usage_limit" && (
                          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            LinkedIn usage limit reached part-way, so only some posts were analyzed.
                            Try again later for a full picture.
                          </p>
                        )}
                        {s.postsFailed > 0 && (
                          <p className="text-[11px] text-stone-500">
                            {s.postsFailed} post(s) could not be loaded and were skipped.
                          </p>
                        )}

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-lg bg-[#FFFBF7] border border-orange-100 px-2 py-1.5">
                            <p className="text-[11px] text-stone-500">Positive</p>
                            <p className="text-sm font-semibold text-emerald-700">
                              {s.positive}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#FFFBF7] border border-orange-100 px-2 py-1.5">
                            <p className="text-[11px] text-stone-500">Neutral</p>
                            <p className="text-sm font-semibold text-stone-700">
                              {s.neutral}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#FFFBF7] border border-orange-100 px-2 py-1.5">
                            <p className="text-[11px] text-stone-500">Negative</p>
                            <p className="text-sm font-semibold text-red-700">
                              {s.negative}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600">
                          <span className="text-stone-500">Reactions on these posts:</span>
                          {s.totalReactions === 0 ? (
                            <span>0</span>
                          ) : (
                            Object.entries(s.reactionCounts).map(([type, count]) => (
                              <span
                                key={type}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FFFBF7] border border-orange-100"
                              >
                                <span>{PAGE_REACTION_LABELS[type]?.emoji ?? "👍"}</span>
                                <span>{PAGE_REACTION_LABELS[type]?.label ?? type}:</span>
                                <strong>{count}</strong>
                              </span>
                            ))
                          )}
                        </div>

                        {s.posts.length > 0 && (
                          <div className="overflow-x-auto rounded-lg border border-orange-100">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-[#FFF9F4] text-stone-500 border-b border-orange-100">
                                <tr>
                                  <th className="px-3 py-2 font-semibold">Post</th>
                                  <th className="px-3 py-2 font-semibold text-emerald-700">+</th>
                                  <th className="px-3 py-2 font-semibold">0</th>
                                  <th className="px-3 py-2 font-semibold text-red-700">−</th>
                                  <th className="px-3 py-2 font-semibold">Reactions</th>
                                  <th className="px-3 py-2 font-semibold">Mood</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-orange-50">
                                {s.posts.map((p) => {
                                  const openable = mergedPosts.some(
                                    (m) => m.postUrn === p.postUrn
                                  );
                                  return (
                                    <tr key={p.postUrn}>
                                      <td className="px-3 py-2 max-w-[260px]">
                                        <button
                                          type="button"
                                          disabled={!openable}
                                          onClick={() => setDetailPostUrn(p.postUrn)}
                                          className="text-left truncate block w-full text-[#141210] enabled:hover:text-[#EA580C] enabled:cursor-pointer"
                                          title={p.textPreview || p.postUrn}
                                        >
                                          {p.createdAt
                                            ? `${new Date(p.createdAt).toLocaleDateString()} · `
                                            : ""}
                                          {p.textPreview || "(no text)"}
                                        </button>
                                      </td>
                                      <td className="px-3 py-2">{p.positive}</td>
                                      <td className="px-3 py-2">{p.neutral}</td>
                                      <td className="px-3 py-2">{p.negative}</td>
                                      <td className="px-3 py-2">{p.totalReactions}</td>
                                      <td className="px-3 py-2">
                                        <span
                                          className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${moodBadgeClass(
                                            p.overallMood
                                          )}`}
                                        >
                                          {p.overallMood}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <p className="text-[11px] text-stone-500">
                          Basic word-based analysis, English and Hinglish. May miss sarcasm.
                          Comments counted are those posted in this window; reactions are
                          all-time totals on these posts.
                        </p>
                      </div>
                    );
                  })()}
              </div>
            )}
          </div>
        )}

        {feedError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700">
            {feedError}
          </div>
        )}

        {/* Skeleton Loading */}
        {(feedLoading || isInitialAutoLoading) && visiblePosts.length === 0 && (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-xl border border-orange-100 bg-[#FFFBF7] p-4 space-y-2 animate-pulse"
              >
                <div className="h-4 w-1/3 bg-orange-100 rounded" />
                <div className="h-3 w-full bg-orange-50 rounded" />
                <div className="h-3 w-2/3 bg-orange-50 rounded" />
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!feedLoading && !isInitialAutoLoading && visiblePosts.length === 0 && (
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-6 text-center text-stone-500">
            {isMemberMode
              ? "No personal posts created in this session yet. Use the composer above to publish a post."
              : "No posts found for this filter yet. Create a new post in the composer above."}
          </div>
        )}

        {/* LinkedIn-style Feed Cards */}
        {visiblePosts.length > 0 && (
          <div className="space-y-4">
            {visiblePosts.map((post) => {
              const fullText = post.text || post.textPreview;
              const isExpanded = Boolean(expandedUrns[post.postUrn]);
              const isDraft = post.lifecycleState.toUpperCase() === "DRAFT";
              const cachedImgUrl =
                post.imageUrns[0] ? imageUrlCache[post.imageUrns[0]] : null;

              return (
                <LazyVisibilityCard
                  key={post.postUrn}
                  onVisible={() => handleLazyVisibleCard(post)}
                  onClick={() => void openPostDetail(post)}
                  className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3 shadow-sm hover:border-orange-300 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PageAvatar
                        page={activePage}
                        size="sm"
                        fallbackInitials={isMemberMode ? "ME" : undefined}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#141210] truncate">
                          {activeAuthorName}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {post.createdAt
                            ? new Date(post.createdAt).toLocaleString()
                            : "Created in this session"}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                        isDraft
                          ? "bg-amber-50 border-amber-200 text-amber-800"
                          : "bg-emerald-50 border-emerald-200 text-emerald-800"
                      }`}
                    >
                      {isDraft ? "Draft" : "Published"}
                    </span>
                  </div>

                  <div className="text-xs text-[#141210] whitespace-pre-wrap break-words">
                    {fullText ? (
                      <>
                        <span>
                          {renderFormattedCommentary(
                            isExpanded || fullText.length <= 180
                              ? fullText
                              : `${fullText.slice(0, 180)}...`
                          )}
                        </span>
                        {fullText.length > 180 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedUrns((prev) => ({
                                ...prev,
                                [post.postUrn]: !isExpanded,
                              }))
                            }
                            className="ml-1.5 font-semibold text-stone-500 hover:text-[#EA580C] cursor-pointer"
                          >
                            {isExpanded ? "see less" : "see more"}
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-stone-400">(No text)</span>
                    )}
                  </div>

                  {/* Images (local previews or on-demand fetched URLs) */}
                  {post.localImageUrls && post.localImageUrls.length > 0 ? (
                    <div
                      className={`grid gap-2 ${
                        post.localImageUrls.length > 1
                          ? "grid-cols-2"
                          : "grid-cols-1"
                      }`}
                    >
                      {post.localImageUrls.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={`${src}-${i}`}
                          src={src}
                          alt={`Post media ${i + 1}`}
                          className="w-full max-h-52 object-cover rounded-xl border border-orange-100"
                        />
                      ))}
                    </div>
                  ) : post.imageUrns.length > 0 ? (
                    cachedImgUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cachedImgUrl}
                        alt="Post media"
                        className="w-full max-h-52 object-cover rounded-xl border border-orange-100"
                      />
                    ) : (
                      <div className="rounded-xl bg-white border border-orange-100 px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-stone-500">
                          Image attached ({post.imageUrns.length})
                        </span>
                        <button
                          type="button"
                          disabled={loadingImageUrn === post.postUrn}
                          onClick={() => void handleLoadImageForPost(post)}
                          className="px-3 py-1 rounded-lg bg-[#FFF9F4] border border-orange-200 font-semibold text-[#EA580C] cursor-pointer disabled:opacity-60"
                        >
                          {loadingImageUrn === post.postUrn
                            ? "Loading..."
                            : "Load image"}
                        </button>
                      </div>
                    )
                  ) : null}

                  <div
                    className="text-[11px] text-stone-500"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {renderReactionBadges(post.counts)}
                  </div>

                  {editingUrn === post.postUrn && (
                    <div
                      className="space-y-2 pt-2 border-t border-orange-100"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <textarea
                        rows={3}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <EmojiPickerButton
                          compact
                          onSelect={(em) =>
                            setEditingText((prev) => `${prev}${em}`)
                          }
                          label="Add emoji"
                        />
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handlePatchPost(post.postUrn, {
                                commentary: editingText,
                              })
                            }
                            className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer"
                          >
                            Save edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUrn(null)}
                            className="px-3.5 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {confirmDeleteUrn === post.postUrn && (
                    <div
                      className="rounded-xl bg-red-50 border border-red-200 p-3 flex flex-wrap items-center justify-between gap-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-red-700 font-semibold">
                        Delete this post permanently?
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleDeletePost(post.postUrn)}
                          className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUrn(null)}
                          className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* LinkedIn-style Action Bar */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-orange-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {!isMemberMode && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setReactionPickerUrn((prev) =>
                                prev === post.postUrn ? null : post.postUrn
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                              activeReactions[post.postUrn]
                                ? "bg-orange-50 border-[#EA580C] text-[#EA580C]"
                                : "bg-white border-orange-200 text-[#141210] hover:border-[#EA580C]"
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>
                              {activeReactions[post.postUrn]
                                ? LINKEDIN_PAGE_REACTION_OPTIONS.find(
                                    (r) => r.type === activeReactions[post.postUrn]
                                  )?.label ?? "Reacted"
                                : "Like"}
                            </span>
                          </button>

                          {reactionPickerUrn === post.postUrn && (
                            <div className="absolute left-0 bottom-full mb-1.5 z-30 flex items-center gap-1 rounded-full bg-white border border-orange-200 shadow-lg px-2 py-1">
                              {LINKEDIN_PAGE_REACTION_OPTIONS.map((r) => (
                                <button
                                  key={r.type}
                                  type="button"
                                  title={r.label}
                                  onClick={() =>
                                    void handleReactToPost(post.postUrn, r.type)
                                  }
                                  className="w-7 h-7 rounded-full hover:bg-orange-50 text-base flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                                >
                                  {r.emoji}
                                </button>
                              ))}
                              {activeReactions[post.postUrn] && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReactionPickerUrn(null);
                                    void handleRemovePostReaction(post.postUrn);
                                  }}
                                  className="px-2 py-0.5 text-[10px] font-semibold text-red-600 cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {!isMemberMode && (
                        <button
                          type="button"
                          onClick={() => void openPostDetail(post)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Comment</span>
                        </button>
                      )}

                      {!isMemberMode && !isDraft && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setRepostUrn((prev) =>
                                prev === post.postUrn ? null : post.postUrn
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-orange-200 font-semibold text-[#141210] hover:border-[#EA580C] cursor-pointer"
                          >
                            <Repeat2 className="w-3.5 h-3.5" />
                            <span>Repost</span>
                          </button>
                          {repostUrn === post.postUrn && (
                            <div className="absolute left-0 bottom-full mb-1.5 z-30 w-64 rounded-xl bg-white border border-orange-200 shadow-lg p-3 space-y-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleRepost(post.postUrn, "")}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg font-semibold text-[#141210] hover:bg-orange-50 cursor-pointer"
                              >
                                Repost
                              </button>
                              <div className="border-t border-orange-100 pt-2 space-y-1.5">
                                <textarea
                                  rows={2}
                                  value={repostThoughts}
                                  onChange={(e) =>
                                    setRepostThoughts(e.target.value)
                                  }
                                  placeholder="Repost with your thoughts..."
                                  className="w-full rounded-lg bg-[#FFFBF7] border border-orange-200 p-2 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={actionBusy || !repostThoughts.trim()}
                                  onClick={() =>
                                    void handleRepost(
                                      post.postUrn,
                                      repostThoughts
                                    )
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#EA580C] text-white font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Repost with your thoughts
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {isDraft && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void handlePatchPost(post.postUrn, {
                              lifecycleState: "PUBLISHED",
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer"
                        >
                          Publish draft
                        </button>
                      )}
                    </div>

                    {/* "..." Overflow Menu */}
                    <div className="relative">
                      <button
                        type="button"
                        aria-label="More post actions"
                        onClick={() =>
                          setCardMenuUrn((prev) =>
                            prev === post.postUrn ? null : post.postUrn
                          )
                        }
                        className="w-8 h-8 rounded-lg bg-white border border-orange-200 flex items-center justify-center text-stone-600 hover:border-[#EA580C] cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {cardMenuUrn === post.postUrn && (
                        <div className="absolute right-0 bottom-full mb-1.5 z-30 w-44 rounded-xl bg-white border border-orange-200 shadow-lg py-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setCardMenuUrn(null);
                              setEditingUrn(post.postUrn);
                              setEditingText(fullText);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-orange-50 font-medium text-[#141210] cursor-pointer"
                          >
                            Edit post
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCardMenuUrn(null);
                              handleCopyLink(post.postUrn);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-orange-50 font-medium text-[#141210] flex items-center gap-2 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy link</span>
                          </button>
                          <a
                            href={`https://www.linkedin.com/feed/update/${encodeURIComponent(
                              post.postUrn
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => setCardMenuUrn(null)}
                            className="w-full text-left px-3 py-1.5 hover:bg-orange-50 font-medium text-[#141210] flex items-center gap-2"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>View on LinkedIn</span>
                          </a>
                          {!isMemberMode && !isDraft && (
                            <button
                              type="button"
                              onClick={() => {
                                setCardMenuUrn(null);
                                void handlePatchPost(post.postUrn, {
                                  commentsState: "CLOSED",
                                });
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-orange-50 font-medium text-[#141210] cursor-pointer"
                            >
                              Disable comments
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setCardMenuUrn(null);
                              setConfirmDeleteUrn(post.postUrn);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-red-50 font-medium text-red-700 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </LazyVisibilityCard>
              );
            })}

            {activeCache?.hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={feedLoading}
                  onClick={() => void loadFeed(activeCache.nextStart, true)}
                  className="px-4 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer disabled:opacity-60"
                >
                  {feedLoading ? "Loading..." : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <LinkedInPostDetailDrawer
        post={detailPost}
        organizationId={activePage?.organizationId}
        authorName={activeAuthorName}
        authorAvatar={
          <PageAvatar
            page={activePage}
            size="sm"
            fallbackInitials={isMemberMode ? "ME" : undefined}
          />
        }
        isMemberMode={isMemberMode}
        imageUrlCache={imageUrlCache}
        renderFormattedText={renderFormattedCommentary}
        comments={comments}
        commentsLoading={commentsLoading}
        commentsHasMore={commentsHasMore}
        commentsError={commentsError}
        postAnalytics={
          detailPost ? postAnalyticsMap[detailPost.postUrn] ?? null : null
        }
        postAnalyticsLoading={postAnalyticsLoading}
        activeReaction={
          detailPost ? activeReactions[detailPost.postUrn] ?? null : null
        }
        actionBusy={actionBusy}
        onClose={closeDetailDrawer}
        onRefreshPost={async (urn) => {
          await Promise.allSettled([
            handleLoadCounts(urn),
            loadCommentsForPost(urn, 0, false),
          ]);
        }}
        onSaveEdit={async (urn, text) => {
          await handlePatchPost(urn, { commentary: text });
        }}
        onPublishDraft={async (urn) => {
          await handlePatchPost(urn, { lifecycleState: "PUBLISHED" });
        }}
        onDeletePost={handleDeletePost}
        onReactToPost={handleReactToPost}
        onRemovePostReaction={handleRemovePostReaction}
        onRepost={handleRepost}
        onToggleCommentsState={async (urn, state) => {
          await handlePatchPost(urn, { commentsState: state });
        }}
        onCopyLink={handleCopyLink}
        onLoadMoreComments={async () => {
          if (detailPost) {
            await loadCommentsForPost(detailPost.postUrn, commentsStart + 15, true);
          }
        }}
        onSubmitComment={handleDrawerSubmitComment}
        onEditComment={handleEditComment}
        onLikeComment={handleLikeComment}
        onDeleteComment={handleDeleteComment}
      />
    </div>
  );
}
