"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Film,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageCircle,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type {
  AnalyticsMediaChild,
  FacebookDashboardPayload,
  FacebookPagePost,
  InstagramDashboardPayload,
  InstagramMediaPost,
} from "@/Backend/Meta/analytics";
import type { HydratedScheduledPost } from "@/Backend/Publisher/scheduler";
import MetaAutomationPanel from "@/Frontend/Social Media/Meta/MetaAutomationPanel";
import PlatformMessagesModal from "@/Frontend/Social Media/Meta/PlatformMessagesModal";
import PostCommentsSection from "@/Frontend/Social Media/Meta/PostCommentsSection";

export interface PlatformConnectionSummary {
  id: string;
  platform: "facebook" | "instagram";
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageName?: string;
  status: "connected" | "expired" | "revoked" | "disconnected";
  lastError?: string | null;
}

export interface DiscoveredAccountItem {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  connected: boolean;
}

type UnifiedPostItem =
  | { platform: "instagram"; raw: InstagramMediaPost }
  | { platform: "facebook"; raw: FacebookPagePost };

interface MetaPlatformDashboardProps {
  platform: "facebook" | "instagram";
  connections: PlatformConnectionSummary[];
  onVerifyConnection: (connectionId: string) => Promise<void>;
  onDisconnectConnection: (connectionId: string, name: string) => Promise<void>;
  busyConnectionId: string | null;
  onRefreshConnections: () => Promise<void>;
}

function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "N/A";
  return new Intl.NumberFormat("en-US").format(val);
}

function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "N/A";
  return `${val.toFixed(2)}%`;
}

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(dt);
}

function normalizeFormatFilter(
  post: UnifiedPostItem
): "image" | "video" | "reel" | "carousel" | "other" {
  if (post.platform === "instagram") {
    if (post.raw.mediaProductType === "REELS") return "reel";
    if (post.raw.mediaType === "VIDEO") return "video";
    if (post.raw.mediaType === "CAROUSEL_ALBUM") return "carousel";
    return "image";
  }
  const f = post.raw.formatType;
  if (f === "reel") return "reel";
  if (f === "video") return "video";
  if (f === "album") return "carousel";
  if (f === "image") return "image";
  return "other";
}

function getPostTitle(post: UnifiedPostItem): string {
  const txt =
    post.platform === "instagram" ? post.raw.caption : post.raw.message;
  return txt.trim() || "(No caption provided)";
}

function getPostTimestamp(post: UnifiedPostItem): string {
  return post.platform === "instagram"
    ? post.raw.timestamp
    : post.raw.createdTime;
}

function getPostPreviewImage(post: UnifiedPostItem): string | undefined {
  return post.platform === "instagram"
    ? post.raw.thumbnailUrl || post.raw.mediaUrl
    : post.raw.mediaUrl;
}

function getPostChildren(post: UnifiedPostItem): AnalyticsMediaChild[] {
  return post.raw.children || [];
}

export default function MetaPlatformDashboard({
  platform,
  connections,
  onVerifyConnection,
  onDisconnectConnection,
  busyConnectionId,
  onRefreshConnections,
}: MetaPlatformDashboardProps) {
  const [selectedConnectionId, setSelectedConnectionId] = useState<string>(
    () => connections[0]?.id || ""
  );

  const activeConnection =
    connections.find((c) => c.id === selectedConnectionId) ||
    connections[0] ||
    null;
  const activeConnectionId = activeConnection?.id || "";

  const [igPayload, setIgPayload] = useState<InstagramDashboardPayload | null>(
    null
  );
  const [fbPayload, setFbPayload] = useState<FacebookDashboardPayload | null>(
    null
  );
  const [accountSchedules, setAccountSchedules] = useState<
    HydratedScheduledPost[]
  >([]);
  const [loadedKey, setLoadedKey] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Filter & Search
  const [formatFilter, setFormatFilter] = useState<
    "all" | "image" | "video" | "reel" | "carousel"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Post Detail Modal & Edit/Delete State
  const [selectedPost, setSelectedPost] = useState<UnifiedPostItem | null>(
    null
  );
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [refreshingPost, setRefreshingPost] = useState(false);
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editCaptionDraft, setEditCaptionDraft] = useState("");
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const [modalActionError, setModalActionError] = useState<string | null>(null);

  // Discover Additional Accounts Panel
  const [showManageAccounts, setShowManageAccounts] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredAccountItem[] | null>(
    null
  );
  const [selectedDiscoverIds, setSelectedDiscoverIds] = useState<string[]>([]);
  const [connectingExtra, setConnectingExtra] = useState(false);

  // Embedded Direct / Page Messages Drawer
  const [showMessagesModal, setShowMessagesModal] = useState(false);
  const [platformUnreadDmCount, setPlatformUnreadDmCount] = useState(0);

  useEffect(() => {
    if (!activeConnectionId) return;
    let active = true;
    const dmBucket = platform === "instagram" ? "ig_dms" : "fb_messages";
    const loadDmBadge = () => {
      fetch(
        `/api/integrations/meta/inbox?filter=${dmBucket}&connectionId=${encodeURIComponent(
          activeConnectionId
        )}&unreadOnly=1`,
        { cache: "no-store" }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              threads?: Array<{ unreadCount: number }>;
            } | null
          ) => {
            if (!active || !data?.threads) return;
            const total = data.threads.reduce(
              (acc, t) => acc + (t.unreadCount || 0),
              0
            );
            setPlatformUnreadDmCount(total);
          }
        )
        .catch(() => {});
    };
    loadDmBadge();
    window.addEventListener("adstudiox:inbox-changed", loadDmBadge);

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("messages") === "1") {
        Promise.resolve().then(() => {
          if (active) setShowMessagesModal(true);
        });
      }
    }

    return () => {
      active = false;
      window.removeEventListener("adstudiox:inbox-changed", loadDmBadge);
    };
  }, [activeConnectionId, platform]);

  const currentKey = `${platform}:${activeConnectionId}:${refreshTick}`;
  const endpointBase =
    platform === "instagram"
      ? "/api/integrations/meta/instagram/analytics"
      : "/api/integrations/meta/facebook/analytics";

  useEffect(() => {
    if (!activeConnectionId) return;
    let active = true;

    Promise.all([
      fetch(
        `${endpointBase}?connectionId=${encodeURIComponent(activeConnectionId)}`,
        { cache: "no-store" }
      ),
      fetch("/api/publisher/scheduled", { cache: "no-store" }).catch(() => null),
    ])
      .then(async ([res, schedRes]) => {
        if (!active) return;
        if (schedRes && schedRes.ok) {
          const sJson = (await schedRes.json()) as {
            scheduled?: HydratedScheduledPost[];
          };
          setAccountSchedules(sJson.scheduled || []);
        }
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(
            (json as { error?: string }).error ||
              `Failed to load ${platform} analytics.`
          );
          setLoadedKey(currentKey);
          return;
        }
        setErrorMsg(null);
        if (platform === "instagram") {
          const payload = json as InstagramDashboardPayload;
          setIgPayload(payload);
          setFbPayload(null);
          if (typeof window !== "undefined") {
            const targetPostId = new URLSearchParams(window.location.search).get(
              "postId"
            );
            const matched = targetPostId
              ? payload.posts.find((p) => p.id === targetPostId)
              : null;
            if (matched) {
              setSelectedPost({ platform: "instagram", raw: matched });
            }
          }
        } else {
          const payload = json as FacebookDashboardPayload;
          setFbPayload(payload);
          setIgPayload(null);
          if (typeof window !== "undefined") {
            const targetPostId = new URLSearchParams(window.location.search).get(
              "postId"
            );
            const matched = targetPostId
              ? payload.posts.find((p) => p.id === targetPostId)
              : null;
            if (matched) {
              setSelectedPost({ platform: "facebook", raw: matched });
            }
          }
        }
        setLoadedKey(currentKey);
      })
      .catch(() => {
        if (active) {
          setErrorMsg(`Network error loading ${platform} analytics.`);
          setLoadedKey(currentKey);
        }
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });

    return () => {
      active = false;
    };
  }, [activeConnectionId, endpointBase, platform, currentKey]);

  const activePayload = platform === "instagram" ? igPayload : fbPayload;
  const isInitialLoading =
    Boolean(activeConnectionId) && loadedKey !== currentKey && !refreshing;

  const handleRefresh = () => {
    if (!activeConnectionId) return;
    setRefreshing(true);
    setErrorMsg(null);
    setRefreshTick((t) => t + 1);
  };

  const handleLoadMore = async () => {
    const nextCursor = activePayload?.paging?.nextCursor;
    if (!activeConnectionId || !nextCursor || loadingMore) return;

    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${endpointBase}?connectionId=${encodeURIComponent(
          activeConnectionId
        )}&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(
          (json as { error?: string }).error || "Failed to load more posts."
        );
        return;
      }

      if (platform === "instagram") {
        const pageData = json as InstagramDashboardPayload;
        setIgPayload((prev) =>
          prev
            ? {
                ...prev,
                posts: [
                  ...prev.posts,
                  ...pageData.posts.filter(
                    (p) => !prev.posts.some((existing) => existing.id === p.id)
                  ),
                ],
                paging: pageData.paging,
                lastUpdated: pageData.lastUpdated,
              }
            : pageData
        );
      } else {
        const pageData = json as FacebookDashboardPayload;
        setFbPayload((prev) =>
          prev
            ? {
                ...prev,
                posts: [
                  ...prev.posts,
                  ...pageData.posts.filter(
                    (p) => !prev.posts.some((existing) => existing.id === p.id)
                  ),
                ],
                paging: pageData.paging,
                lastUpdated: pageData.lastUpdated,
              }
            : pageData
        );
      }
    } catch {
      setErrorMsg("Network error loading additional posts.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRefreshSinglePost = async () => {
    if (!selectedPost || !activeConnectionId || refreshingPost) return;
    setRefreshingPost(true);
    try {
      const paramName =
        selectedPost.platform === "instagram" ? "mediaId" : "postId";
      const res = await fetch(
        `${endpointBase}?connectionId=${encodeURIComponent(
          activeConnectionId
        )}&${paramName}=${encodeURIComponent(selectedPost.raw.id)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;

      if (selectedPost.platform === "instagram") {
        const data = (await res.json()) as {
          post?: InstagramMediaPost;
          lastUpdated?: string;
        };
        if (data.post) {
          const updatedPost = data.post;
          setSelectedPost({ platform: "instagram", raw: updatedPost });
          setIgPayload((prev) =>
            prev
              ? {
                  ...prev,
                  lastUpdated: data.lastUpdated || prev.lastUpdated,
                  posts: prev.posts.map((p) =>
                    p.id === updatedPost.id ? updatedPost : p
                  ),
                }
              : prev
          );
        }
      } else {
        const data = (await res.json()) as {
          post?: FacebookPagePost;
          lastUpdated?: string;
        };
        if (data.post) {
          const updatedPost = data.post;
          setSelectedPost({ platform: "facebook", raw: updatedPost });
          setFbPayload((prev) =>
            prev
              ? {
                  ...prev,
                  lastUpdated: data.lastUpdated || prev.lastUpdated,
                  posts: prev.posts.map((p) =>
                    p.id === updatedPost.id ? updatedPost : p
                  ),
                }
              : prev
          );
        }
      }
    } finally {
      setRefreshingPost(false);
    }
  };

  const openPostModal = (
    item: UnifiedPostItem,
    initialMode: "view" | "edit" | "delete" = "view"
  ) => {
    setSelectedPost(item);
    setVideoLoadFailed(false);
    setCarouselIdx(0);
    setModalActionError(null);
    setIsEditingPost(initialMode === "edit");
    setConfirmDeletePost(initialMode === "delete");
    setEditCaptionDraft(
      item.platform === "instagram" ? item.raw.caption : item.raw.message
    );
  };

  const handleSaveFacebookEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || selectedPost.platform !== "facebook") return;
    const trimmed = editCaptionDraft.trim();
    if (!trimmed) {
      setModalActionError("Post caption cannot be empty.");
      return;
    }

    setSavingPostEdit(true);
    setModalActionError(null);
    try {
      const res = await fetch("/api/integrations/meta/facebook/posts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectionId: activeConnectionId,
          postId: selectedPost.raw.id,
          message: trimmed,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setModalActionError(data.error || "Failed to update post caption.");
        return;
      }

      const updatedPost: FacebookPagePost = {
        ...selectedPost.raw,
        message: trimmed,
      };
      setSelectedPost({ platform: "facebook", raw: updatedPost });
      setFbPayload((prev) =>
        prev
          ? {
              ...prev,
              posts: prev.posts.map((p) =>
                p.id === updatedPost.id ? updatedPost : p
              ),
            }
          : prev
      );
      setIsEditingPost(false);
      setActionSuccessMsg("Facebook post caption updated.");
    } catch {
      setModalActionError("Network error updating post caption.");
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleDeleteSelectedPost = async () => {
    if (!selectedPost || !activeConnectionId) return;
    setDeletingPost(true);
    setModalActionError(null);

    try {
      const url =
        selectedPost.platform === "instagram"
          ? `/api/integrations/meta/instagram/posts?connectionId=${encodeURIComponent(
              activeConnectionId
            )}&mediaId=${encodeURIComponent(selectedPost.raw.id)}`
          : `/api/integrations/meta/facebook/posts?connectionId=${encodeURIComponent(
              activeConnectionId
            )}&postId=${encodeURIComponent(selectedPost.raw.id)}`;

      const res = await fetch(url, { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setModalActionError(
          data.error ||
            `Failed to delete post from ${
              selectedPost.platform === "instagram" ? "Instagram" : "Facebook"
            }.`
        );
        return;
      }

      const deletedId = selectedPost.raw.id;
      if (selectedPost.platform === "instagram") {
        setIgPayload((prev) =>
          prev
            ? {
                ...prev,
                overview: {
                  ...prev.overview,
                  totalPosts:
                    typeof prev.overview.totalPosts === "number"
                      ? Math.max(0, prev.overview.totalPosts - 1)
                      : prev.overview.totalPosts,
                },
                posts: prev.posts.filter((p) => p.id !== deletedId),
              }
            : prev
        );
      } else {
        setFbPayload((prev) =>
          prev
            ? {
                ...prev,
                overview: {
                  ...prev.overview,
                  totalPublishedPosts:
                    typeof prev.overview.totalPublishedPosts === "number"
                      ? Math.max(0, prev.overview.totalPublishedPosts - 1)
                      : prev.overview.totalPublishedPosts,
                },
                posts: prev.posts.filter((p) => p.id !== deletedId),
              }
            : prev
        );
      }

      setActionSuccessMsg(
        `Post deleted from ${
          selectedPost.platform === "instagram" ? "Instagram" : "Facebook"
        }.`
      );
      setSelectedPost(null);
      setConfirmDeletePost(false);
      setIsEditingPost(false);
    } catch {
      setModalActionError("Network error deleting post.");
    } finally {
      setDeletingPost(false);
    }
  };

  const handleDiscoverAdditional = async () => {
    setDiscovering(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/integrations/meta/discover?platform=${platform}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        accounts?: DiscoveredAccountItem[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to discover ${platform} accounts.`);
        return;
      }
      const list = data.accounts || [];
      setDiscovered(list);
      setSelectedDiscoverIds(
        list.filter((a) => !a.connected).map((a) => a.externalAccountId)
      );
    } catch {
      setErrorMsg(`Network error discovering ${platform} accounts.`);
    } finally {
      setDiscovering(false);
    }
  };

  const handleConnectExtraAccounts = async () => {
    if (selectedDiscoverIds.length === 0) return;
    setConnectingExtra(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/integrations/meta/accounts/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          selectedAccountIds: selectedDiscoverIds,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Failed to connect selected accounts.");
        return;
      }
      setDiscovered(null);
      setSelectedDiscoverIds([]);
      await onRefreshConnections();
      handleRefresh();
    } catch {
      setErrorMsg("Network error connecting accounts.");
    } finally {
      setConnectingExtra(false);
    }
  };

  const allPosts: UnifiedPostItem[] =
    platform === "instagram"
      ? (igPayload?.posts || []).map((raw) => ({ platform: "instagram", raw }))
      : (fbPayload?.posts || []).map((raw) => ({ platform: "facebook", raw }));

  const filteredPosts = allPosts.filter((item) => {
    const matchesFormat =
      formatFilter === "all" || normalizeFormatFilter(item) === formatFilter;
    if (!matchesFormat) return false;
    if (!searchQuery.trim()) return true;
    return getPostTitle(item)
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase());
  });

  if (!activeConnection) {
    return null;
  }

  const upcomingForAccount = accountSchedules.filter(
    (s) =>
      s.selectedConnectionIds.includes(activeConnectionId) &&
      (s.status === "scheduled" ||
        s.status === "publishing" ||
        s.status === "failed" ||
        s.status === "partial")
  );

  return (
    <div className="space-y-6">
      {/* Account Overview & Controls Card */}
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-6">
        {/* Top Row: Account Switcher, Sync & Last Updated */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-orange-100">
          <div className="flex items-center gap-4 min-w-0">
            {(platform === "instagram"
              ? igPayload?.overview.profilePictureUrl
              : fbPayload?.overview.pictureUrl) ||
            activeConnection.pictureUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  (platform === "instagram"
                    ? igPayload?.overview.profilePictureUrl
                    : fbPayload?.overview.pictureUrl) ||
                  activeConnection.pictureUrl
                }
                alt={activeConnection.accountName}
                className="w-14 h-14 rounded-2xl object-cover border border-orange-200/80 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#EA580C] to-[#F97316] text-white font-bold text-lg flex items-center justify-center shrink-0">
                {activeConnection.accountName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-semibold text-[#141210] truncate">
                  {activePayload?.account.accountName ||
                    activeConnection.accountName}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                  Connected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
                {platform === "instagram" &&
                  (igPayload?.account.username || activeConnection.username) && (
                    <span className="font-medium text-[#EA580C]">
                      @
                      {igPayload?.account.username || activeConnection.username}
                    </span>
                  )}
                {platform === "facebook" &&
                  (fbPayload?.account.category || activeConnection.category) && (
                    <span>
                      {fbPayload?.account.category || activeConnection.category}
                    </span>
                  )}
                <span>ID: {activeConnection.externalAccountId}</span>
                {activePayload?.lastUpdated && (
                  <span className="inline-flex items-center gap-1 text-stone-400">
                    <Clock className="w-3 h-3" />
                    <span>
                      Updated {formatDateTime(activePayload.lastUpdated)}
                    </span>
                  </span>
                )}
              </div>

              {platform === "instagram" && igPayload?.overview.biography && (
                <p className="text-xs text-stone-600 line-clamp-2 max-w-2xl">
                  {igPayload.overview.biography}
                </p>
              )}
              {platform === "facebook" && fbPayload?.overview.about && (
                <p className="text-xs text-stone-600 line-clamp-2 max-w-2xl">
                  {fbPayload.overview.about}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {connections.length > 1 && (
              <select
                aria-label={`Select connected ${platform} account`}
                value={activeConnection.id}
                onChange={(e) => {
                  setSelectedConnectionId(e.target.value);
                  setSelectedPost(null);
                  setFormatFilter("all");
                  setSearchQuery("");
                }}
                className="rounded-xl bg-[#FFFBF7] border border-orange-200 px-3 py-2 text-xs font-semibold text-[#141210] outline-none focus:border-[#EA580C]"
              >
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.username ? `@${c.username}` : c.accountName}
                  </option>
                ))}
              </select>
            )}

            <Link
              href={`/publisher?schedule=1&platform=${platform}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Schedule Post</span>
            </Link>

            <button
              type="button"
              onClick={() => setShowMessagesModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>{platform === "instagram" ? "Messages" : "Page Messages"}</span>
              {platformUnreadDmCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-bold leading-none">
                  {platformUnreadDmCount}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={refreshing || isInitialLoading}
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(234,88,12,0.4)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshing || isInitialLoading ? "animate-spin" : ""
                }`}
              />
              <span>Refresh Insights</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !showManageAccounts;
                setShowManageAccounts(next);
                if (next && discovered === null) {
                  handleDiscoverAdditional();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBF7] border border-orange-200 text-xs font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{showManageAccounts ? "Hide Accounts" : "Accounts"}</span>
            </button>
          </div>
        </div>

        {/* Account Management Drawer (Verify / Disconnect / Add Another) */}
        {showManageAccounts && (
          <div className="rounded-2xl bg-[#FFF9F4] border border-orange-200/80 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#141210]">
                Connected{" "}
                {platform === "facebook"
                  ? "Facebook Pages"
                  : "Instagram Business Accounts"}
              </h3>
              <button
                type="button"
                disabled={discovering}
                onClick={handleDiscoverAdditional}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${discovering ? "animate-spin" : ""}`}
                />
                <span>Check for Additional Accounts</span>
              </button>
            </div>

            <div className="divide-y divide-orange-200/60 bg-white rounded-xl border border-orange-200/70 px-4">
              {connections.map((conn) => {
                const isBusy = busyConnectionId === conn.id;
                return (
                  <div
                    key={conn.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#141210] truncate">
                        {conn.accountName}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {conn.username ? `@${conn.username} · ` : ""}
                        ID: {conn.externalAccountId}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onVerifyConnection(conn.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFBF7] border border-orange-200 text-[11px] font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>Verify</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onDisconnectConnection(conn.id, conn.accountName)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-[11px] font-medium text-red-600 hover:bg-red-50 hover:border-red-300 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {discovered &&
              discovered.filter((d) => !d.connected).length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="text-xs font-semibold text-[#141210]">
                    Available to Connect
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {discovered
                      .filter((d) => !d.connected)
                      .map((item) => {
                        const checked = selectedDiscoverIds.includes(
                          item.externalAccountId
                        );
                        return (
                          <button
                            key={item.externalAccountId}
                            type="button"
                            onClick={() =>
                              setSelectedDiscoverIds((prev) =>
                                prev.includes(item.externalAccountId)
                                  ? prev.filter(
                                      (x) => x !== item.externalAccountId
                                    )
                                  : [...prev, item.externalAccountId]
                              )
                            }
                            className={`text-left rounded-xl p-3 border flex items-center justify-between gap-2 cursor-pointer ${
                              checked
                                ? "bg-white border-[#EA580C]"
                                : "bg-white/75 border-orange-200/70"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#141210] truncate">
                                {item.accountName}
                              </div>
                              <div className="text-[11px] text-stone-500 truncate">
                                {item.username ? `@${item.username} · ` : ""}
                                ID: {item.externalAccountId}
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              readOnly
                              checked={checked}
                              className="accent-[#EA580C]"
                            />
                          </button>
                        );
                      })}
                  </div>
                  <button
                    type="button"
                    disabled={
                      connectingExtra || selectedDiscoverIds.length === 0
                    }
                    onClick={handleConnectExtraAccounts}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {connectingExtra && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>Connect Selected</span>
                  </button>
                </div>
              )}
          </div>
        )}

        {/* Overview KPI Grid */}
        {isInitialLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5 animate-pulse space-y-2"
              >
                <div className="h-3 w-24 bg-orange-100 rounded" />
                <div className="h-7 w-20 bg-orange-100 rounded" />
              </div>
            ))}
          </div>
        ) : platform === "instagram" ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Total Posts
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(igPayload?.overview.totalPosts)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Total Followers
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(igPayload?.overview.totalFollowers)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Total Following
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(igPayload?.overview.totalFollowing)}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Page Followers
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(fbPayload?.overview.totalFollowers)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Page Likes
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(fbPayload?.overview.totalLikes)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-5">
              <div className="text-xs font-medium text-stone-500">
                Published Posts
              </div>
              <div className="text-2xl font-bold text-[#141210] mt-1 tabular-nums">
                {formatNumber(
                  fbPayload?.overview.totalPublishedPosts ??
                    fbPayload?.posts.length
                )}
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {actionSuccessMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center justify-between gap-2.5">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionSuccessMsg}</span>
            </span>
            <button
              type="button"
              onClick={() => setActionSuccessMsg(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activePayload?.permissionNotice && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{activePayload.permissionNotice}</span>
          </div>
        )}

        {upcomingForAccount.length > 0 && (
          <div className="rounded-2xl bg-[#FFF9F4] border border-orange-200/80 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Calendar className="w-4 h-4 text-[#EA580C] shrink-0" />
              <div className="min-w-0">
                <strong className="text-[#141210]">
                  {upcomingForAccount.length} Scheduled / Pending Post
                  {upcomingForAccount.length > 1 ? "s" : ""}
                </strong>
                <span className="text-stone-500 ml-2 truncate">
                  Next: {upcomingForAccount[0].localDate} at{" "}
                  {upcomingForAccount[0].localTime} (
                  {upcomingForAccount[0].timezone})
                </span>
              </div>
            </div>
            <Link
              href={`/publisher?tab=scheduled&platform=${platform}`}
              className="inline-flex items-center gap-1 font-semibold text-[#EA580C] hover:underline shrink-0"
            >
              <span>Manage Schedule</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>

      {/* Published Posts & Analytics Feed */}
      <div className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-7 shadow-[0_10px_30px_-18px_rgba(20,18,16,0.08)] space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-orange-100">
          <div>
            <h3 className="text-base sm:text-lg font-semibold text-[#141210]">
              Published Posts &amp; Performance
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Select any post, carousel, video, or Reel to inspect live Meta
              Graph API v27.0 metrics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by caption..."
                className="rounded-xl bg-[#FFFBF7] border border-orange-200/80 pl-8 pr-3 py-1.5 text-xs text-[#141210] placeholder:text-stone-400 outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/80 p-1 text-[11px] font-medium">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "image", label: "Images" },
                  { id: "video", label: "Videos" },
                  { id: "reel", label: "Reels" },
                  {
                    id: "carousel",
                    label: platform === "instagram" ? "Carousels" : "Albums",
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFormatFilter(pill.id)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    formatFilter === pill.id
                      ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                      : "text-stone-600 hover:text-[#141210]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isInitialLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-stone-500">
            <Loader2 className="w-5 h-5 text-[#EA580C] animate-spin" />
            <span>Fetching live posts &amp; insights from Meta Graph API...</span>
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Sparkles className="w-6 h-6 text-orange-300 mx-auto" />
            <p className="text-sm font-semibold text-[#141210]">
              {allPosts.length === 0
                ? `No published posts returned for this ${platform === "instagram" ? "Instagram account" : "Facebook Page"}`
                : "No posts match your current filter"}
            </p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              {allPosts.length === 0
                ? "Publish a new post via the Unified Publisher or confirm your Meta App permissions allow reading historical posts."
                : "Try switching format filters or clearing your search query."}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPosts.map((item) => {
                const preview = getPostPreviewImage(item);
                const children = getPostChildren(item);
                const fmt = normalizeFormatFilter(item);
                const label =
                  item.platform === "instagram"
                    ? item.raw.formatLabel
                    : item.raw.formatLabel;

                return (
                  <div
                    key={item.raw.id}
                    className="group rounded-2xl bg-[#FFFDF9] border border-orange-200/75 hover:border-[#EA580C] overflow-hidden shadow-xs hover:shadow-[0_12px_28px_-14px_rgba(234,88,12,0.28)] transition-all flex flex-col"
                  >
                    {/* Clickable Thumbnail & Metrics Preview */}
                    <button
                      type="button"
                      onClick={() => openPostModal(item, "view")}
                      className="text-left flex-1 flex flex-col w-full cursor-pointer"
                    >
                      {/* Media Thumbnail */}
                      <div className="relative aspect-[4/3] w-full bg-[#FFF7ED] overflow-hidden">
                        {preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={preview}
                            alt={getPostTitle(item).slice(0, 60)}
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-orange-300 p-4 text-center">
                            <ImageIcon className="w-7 h-7" />
                            <span className="text-[11px] font-medium text-stone-500 line-clamp-3">
                              {getPostTitle(item)}
                            </span>
                          </div>
                        )}

                        <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-xs text-white text-[10px] font-semibold uppercase tracking-wider">
                          {fmt === "reel" ? (
                            <Film className="w-3 h-3" />
                          ) : fmt === "video" ? (
                            <Play className="w-3 h-3" />
                          ) : fmt === "carousel" ? (
                            <Layers className="w-3 h-3" />
                          ) : (
                            <ImageIcon className="w-3 h-3" />
                          )}
                          <span>
                            {label}
                            {children.length > 1 ? ` · ${children.length}` : ""}
                          </span>
                        </span>
                      </div>

                      {/* Caption & Metrics Summary */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3 w-full">
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-stone-400">
                            {formatDateTime(getPostTimestamp(item))}
                          </div>
                          <p className="text-xs font-medium text-[#141210] line-clamp-2 leading-relaxed">
                            {getPostTitle(item)}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-orange-100 grid grid-cols-4 gap-2 text-[11px]">
                          <div>
                            <span className="text-stone-400 block">Views</span>
                            <strong className="text-[#141210] tabular-nums">
                              {formatNumber(item.raw.metrics.views)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-stone-400 block">Reach</span>
                            <strong className="text-[#141210] tabular-nums">
                              {formatNumber(item.raw.metrics.reach)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-stone-400 block">
                              {item.platform === "instagram"
                                ? "Likes"
                                : "Reactions"}
                            </span>
                            <strong className="text-[#141210] tabular-nums">
                              {item.platform === "instagram"
                                ? formatNumber(item.raw.metrics.likes)
                                : formatNumber(
                                    item.raw.metrics.likesAndReactions
                                  )}
                            </strong>
                          </div>
                          <div>
                            <span className="text-stone-400 block">
                              Eng. Rate
                            </span>
                            <strong className="text-[#EA580C] tabular-nums">
                              {formatPercent(item.raw.metrics.engagementRate)}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Post Card Actions: View / Edit / Delete */}
                    <div className="px-4 py-2.5 bg-[#FFFBF7] border-t border-orange-100 flex items-center justify-between gap-2 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => openPostModal(item, "view")}
                        className="text-stone-600 hover:text-[#EA580C] cursor-pointer"
                      >
                        View Insights
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPostModal(item, "edit")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPostModal(item, "delete")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-red-600 hover:border-red-300 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {activePayload?.paging?.nextCursor && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFFBF7] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {loadingMore && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                  )}
                  <span>
                    {loadingMore ? "Loading Older Posts..." : "Load More Posts"}
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Individual Post / Reel Analytics Detail Modal */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] md:h-[86vh] overflow-y-auto md:overflow-hidden rounded-[28px] bg-white border border-orange-200 shadow-2xl grid grid-cols-1 md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left: Media Preview (Fixed on desktop so only right panel scrolls) */}
            <div className="md:col-span-6 bg-[#141210] flex flex-col items-center justify-center relative min-h-[300px] md:h-full overflow-hidden">
              {(() => {
                const kids = getPostChildren(selectedPost);
                const activeSlide = kids[carouselIdx] || null;

                if (
                  selectedPost.platform === "instagram" &&
                  (selectedPost.raw.mediaType === "VIDEO" ||
                    selectedPost.raw.mediaProductType === "REELS" ||
                    activeSlide?.mediaType === "VIDEO") &&
                  (activeSlide?.mediaUrl || selectedPost.raw.mediaUrl)
                ) {
                  const rawVideoUrl =
                    activeSlide?.mediaUrl || selectedPost.raw.mediaUrl || "";
                  const posterUrl =
                    activeSlide?.thumbnailUrl || selectedPost.raw.thumbnailUrl;
                  if (videoLoadFailed) {
                    return (
                      <div className="relative w-full h-full flex items-center justify-center">
                        {posterUrl && (
                          <img
                            src={posterUrl}
                            alt="Reel preview"
                            className="w-full h-full max-h-[86vh] object-contain opacity-80"
                          />
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-6 text-center gap-3">
                          <p className="text-xs font-medium text-white max-w-xs">
                            Instagram blocked direct video playback for this Reel (expired CDN link or licensed audio).
                          </p>
                          {selectedPost.raw.permalink && (
                            <a
                              href={selectedPost.raw.permalink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-md"
                            >
                              Watch on Instagram ↗
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <video
                      src={`/api/integrations/meta/media-proxy?url=${encodeURIComponent(
                        rawVideoUrl
                      )}`}
                      poster={posterUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setVideoLoadFailed(true)}
                      className="w-full h-full max-h-[86vh] object-contain"
                    />
                  );
                }

                if (
                  selectedPost.platform === "facebook" &&
                  selectedPost.raw.videoUrl
                ) {
                  const rawFbVideoUrl = selectedPost.raw.videoUrl || "";
                  if (videoLoadFailed) {
                    return (
                      <div className="relative w-full h-full flex items-center justify-center">
                        {selectedPost.raw.mediaUrl && (
                          <img
                            src={selectedPost.raw.mediaUrl}
                            alt="Video preview"
                            className="w-full h-full max-h-[86vh] object-contain opacity-80"
                          />
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 p-6 text-center gap-3">
                          <p className="text-xs font-medium text-white max-w-xs">
                            Video stream unavailable (expired Meta CDN link).
                          </p>
                          {selectedPost.raw.permalinkUrl && (
                            <a
                              href={selectedPost.raw.permalinkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-md"
                            >
                              Watch on Facebook ↗
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <video
                      src={`/api/integrations/meta/media-proxy?url=${encodeURIComponent(
                        rawFbVideoUrl
                      )}`}
                      poster={selectedPost.raw.mediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setVideoLoadFailed(true)}
                      className="w-full h-full max-h-[86vh] object-contain"
                    />
                  );
                }

                const imgSrc =
                  activeSlide?.mediaUrl ||
                  activeSlide?.thumbnailUrl ||
                  getPostPreviewImage(selectedPost);

                if (imgSrc) {
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgSrc}
                      alt="Post preview"
                      className="w-full h-full max-h-[520px] object-contain"
                    />
                  );
                }

                return (
                  <div className="p-8 text-center text-stone-400 text-xs">
                    Text / Link Post Preview Unavailable
                  </div>
                );
              })()}

              {getPostChildren(selectedPost).length > 1 && (
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setCarouselIdx((i) =>
                        i === 0 ? getPostChildren(selectedPost).length - 1 : i - 1
                      )
                    }
                    aria-label="Previous slide"
                    className="w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-medium">
                    {carouselIdx + 1} / {getPostChildren(selectedPost).length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCarouselIdx((i) =>
                        (i + 1) % getPostChildren(selectedPost).length
                      )
                    }
                    aria-label="Next slide"
                    className="w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: Detailed Performance Metrics (Scrollable independently on desktop) */}
            <div className="md:col-span-6 md:h-full md:overflow-y-auto p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[11px] font-semibold text-[#EA580C]">
                      {selectedPost.raw.formatLabel}
                    </span>
                    <div className="text-xs text-stone-400 mt-1.5">
                      Published {formatDateTime(getPostTimestamp(selectedPost))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setModalActionError(null);
                        setConfirmDeletePost(false);
                        setIsEditingPost((v) => !v);
                        setEditCaptionDraft(
                          selectedPost.platform === "instagram"
                            ? selectedPost.raw.caption
                            : selectedPost.raw.message
                        );
                      }}
                      aria-label="Edit post"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFFBF7] border border-orange-200 text-[11px] font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModalActionError(null);
                        setIsEditingPost(false);
                        setConfirmDeletePost((v) => !v);
                      }}
                      aria-label="Delete post"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-[11px] font-medium text-red-600 hover:bg-red-50 hover:border-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPost(null)}
                      aria-label="Close post details"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-[#141210] hover:bg-stone-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {modalActionError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] font-medium text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{modalActionError}</span>
                  </div>
                )}

                {confirmDeletePost && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-2.5 text-xs">
                    <p className="font-semibold text-red-900">
                      Delete this post permanently from{" "}
                      {selectedPost.platform === "instagram"
                        ? "Instagram"
                        : "Facebook"}
                      ?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingPost}
                        onClick={() => setConfirmDeletePost(false)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-[11px] font-medium text-stone-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingPost}
                        onClick={handleDeleteSelectedPost}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {deletingPost && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>Confirm Delete</span>
                      </button>
                    </div>
                  </div>
                )}

                {isEditingPost ? (
                  selectedPost.platform === "facebook" ? (
                    <form onSubmit={handleSaveFacebookEdit} className="space-y-2.5">
                      <textarea
                        rows={4}
                        value={editCaptionDraft}
                        onChange={(e) => setEditCaptionDraft(e.target.value)}
                        placeholder="Update your Facebook Page post caption..."
                        className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200 focus:border-[#EA580C] p-3 text-xs text-[#141210] outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingPostEdit}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {savingPostEdit && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>Save Caption</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingPostEdit}
                          onClick={() => setIsEditingPost(false)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-orange-200 text-xs font-medium text-stone-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="rounded-xl bg-[#FFF9F4] border border-orange-200 p-3.5 space-y-2.5 text-xs">
                      <p className="font-semibold text-[#141210]">
                        Instagram Graph API Limitation
                      </p>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        Meta does not allow editing captions on published
                        Instagram posts via API. You can edit and repost this
                        caption in the Publisher, or delete this post.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/publisher?platform=instagram&caption=${encodeURIComponent(
                            selectedPost.raw.caption || ""
                          )}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-[11px] font-semibold"
                        >
                          <span>Edit &amp; Repost in Publisher</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setIsEditingPost(false)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-orange-200 text-[11px] font-medium text-stone-600 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-xs text-[#141210] leading-relaxed max-h-32 overflow-y-auto whitespace-pre-wrap">
                    {getPostTitle(selectedPost)}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  {selectedPost.platform === "instagram" ? (
                    <>
                      <MetricBox
                        icon={Eye}
                        label="Views / Plays"
                        value={formatNumber(selectedPost.raw.metrics.views)}
                      />
                      <MetricBox
                        icon={Users}
                        label="Reach"
                        value={formatNumber(selectedPost.raw.metrics.reach)}
                      />
                      <MetricBox
                        icon={Heart}
                        label="Likes"
                        value={formatNumber(selectedPost.raw.metrics.likes)}
                      />
                      <MetricBox
                        icon={MessageCircle}
                        label="Comments"
                        value={formatNumber(selectedPost.raw.metrics.comments)}
                      />
                      <MetricBox
                        icon={Share2}
                        label="Shares"
                        value={formatNumber(selectedPost.raw.metrics.shares)}
                      />
                      <MetricBox
                        icon={Bookmark}
                        label="Saves"
                        value={formatNumber(selectedPost.raw.metrics.saves)}
                      />
                      <div className="col-span-2">
                        <MetricBox
                          icon={TrendingUp}
                          label="Engagement Rate"
                          value={formatPercent(
                            selectedPost.raw.metrics.engagementRate
                          )}
                          highlight
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <MetricBox
                        icon={Eye}
                        label="Total Views"
                        value={formatNumber(selectedPost.raw.metrics.views)}
                      />
                      <MetricBox
                        icon={Users}
                        label="Reach"
                        value={formatNumber(selectedPost.raw.metrics.reach)}
                      />
                      <MetricBox
                        icon={Sparkles}
                        label="Impressions"
                        value={formatNumber(
                          selectedPost.raw.metrics.impressions
                        )}
                      />
                      <MetricBox
                        icon={Heart}
                        label="Likes & Reactions"
                        value={formatNumber(
                          selectedPost.raw.metrics.likesAndReactions
                        )}
                      />
                      <MetricBox
                        icon={MessageCircle}
                        label="Comments"
                        value={formatNumber(selectedPost.raw.metrics.comments)}
                      />
                      <MetricBox
                        icon={Share2}
                        label="Shares"
                        value={formatNumber(selectedPost.raw.metrics.shares)}
                      />
                      <MetricBox
                        icon={TrendingUp}
                        label="Total Engagement"
                        value={formatNumber(
                          selectedPost.raw.metrics.totalEngagement
                        )}
                      />
                      <MetricBox
                        icon={TrendingUp}
                        label="Engagement Rate"
                        value={formatPercent(
                          selectedPost.raw.metrics.engagementRate
                        )}
                        highlight
                      />
                    </>
                  )}
                </div>

                {selectedPost.raw.metrics.metricsNote && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {selectedPost.raw.metrics.metricsNote}
                  </p>
                )}

                {activeConnection && (
                  <PostCommentsSection
                    connectionId={activeConnection.id}
                    postId={selectedPost.raw.id}
                    platform={selectedPost.platform}
                    accountName={
                      activeConnection.username
                        ? `@${activeConnection.username}`
                        : activeConnection.accountName
                    }
                  />
                )}
              </div>

              <div className="pt-4 border-t border-orange-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={refreshingPost}
                  onClick={handleRefreshSinglePost}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBF7] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      refreshingPost ? "animate-spin" : ""
                    }`}
                  />
                  <span>Refresh Post Metrics</span>
                </button>

                {(selectedPost.platform === "instagram"
                  ? selectedPost.raw.permalink
                  : selectedPost.raw.permalinkUrl) && (
                  <a
                    href={
                      selectedPost.platform === "instagram"
                        ? selectedPost.raw.permalink
                        : selectedPost.raw.permalinkUrl
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold"
                  >
                    <span>
                      View on{" "}
                      {selectedPost.platform === "instagram"
                        ? "Instagram"
                        : "Facebook"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Floating Messages Pill inside Instagram / Facebook Tab (like Web UI) */}
      {!selectedPost && !showMessagesModal && (
        <button
          type="button"
          onClick={() => setShowMessagesModal(true)}
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white border border-orange-200/90 shadow-[0_12px_32px_-8px_rgba(20,18,16,0.22)] hover:border-[#EA580C] text-xs font-semibold text-[#141210] transition-all cursor-pointer"
        >
          <span className="relative flex items-center justify-center">
            <MessageCircle className="w-4 h-4 text-[#EA580C]" />
            {platformUnreadDmCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center">
                {platformUnreadDmCount}
              </span>
            )}
          </span>
          <span>
            {platform === "instagram" ? "Messages" : "Page Messages"}
          </span>
        </button>
      )}

      <MetaAutomationPanel platform={platform} />

      {activeConnection && (
        <PlatformMessagesModal
          open={showMessagesModal}
          onClose={() => setShowMessagesModal(false)}
          platform={platform}
          connectionId={activeConnection.id}
          accountName={activeConnection.accountName}
          accountUsername={activeConnection.username}
        />
      )}
    </div>
  );
}

function MetricBox({
  icon: Icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 ${
        highlight
          ? "bg-[#FFF9F4] border-orange-200"
          : "bg-[#FFFBF7] border-orange-100"
      }`}
    >
      <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
        <Icon className="w-3 h-3 text-[#EA580C]" />
        <span>{label}</span>
      </div>
      <div
        className={`text-base font-bold mt-0.5 tabular-nums ${
          highlight ? "text-[#EA580C]" : "text-[#141210]"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

