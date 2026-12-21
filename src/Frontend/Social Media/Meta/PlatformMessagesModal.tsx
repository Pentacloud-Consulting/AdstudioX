"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Tag,
  UserCheck,
  Webhook,
  X,
} from "lucide-react";
import type {
  SerializedInboxMessage,
  SerializedInboxThread,
} from "@/Backend/Meta/inbox";
import type { InboxSavedReply } from "@/Backend/Meta/inboxUpgrades";
import type { WorkspaceTeamMember } from "@/Backend/Publisher/approvals";

interface PlatformMessagesModalProps {
  open: boolean;
  onClose: () => void;
  platform: "instagram" | "facebook";
  connectionId: string;
  accountName: string;
  accountUsername?: string;
}

interface UploadedPreview {
  id: string;
  originalName: string;
  previewUrl: string;
}

interface WebhookInfo {
  callbackUrl: string;
  verifyToken: string;
}

function formatRelTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const mins = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function initialsOf(name: string): string {
  const clean = name.replace(/^@/, "").trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return clean.slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function PlatformMessagesModal({
  open,
  onClose,
  platform,
  connectionId,
  accountName,
  accountUsername,
}: PlatformMessagesModalProps) {
  const filterBucket = platform === "instagram" ? "ig_dms" : "fb_messages";

  const [threads, setThreads] = useState<SerializedInboxThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [activeThread, setActiveThread] =
    useState<SerializedInboxThread | null>(null);
  const [messages, setMessages] = useState<SerializedInboxMessage[]>([]);

  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [replyText, setReplyText] = useState("");
  const [attachedImage, setAttachedImage] = useState<UploadedPreview | null>(
    null
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);

  const [showWebhookPanel, setShowWebhookPanel] = useState(false);
  const [webhookInfo, setWebhookInfo] = useState<WebhookInfo | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [savedReplies, setSavedReplies] = useState<InboxSavedReply[]>([]);
  const [teamMembers, setTeamMembers] = useState<WorkspaceTeamMember[]>([]);
  const [showSavedReplies, setShowSavedReplies] = useState(false);
  const [newReplyTitle, setNewReplyTitle] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const selectedIdRef = useRef<string | null>(null);

  useEffect(() => {
    selectedIdRef.current = selectedThreadId;
  }, [selectedThreadId]);

  const loadSavedRepliesAndTeam = useCallback(async () => {
    if (!open) return;
    try {
      const res = await fetch("/api/integrations/meta/inbox/saved-replies", {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        replies?: InboxSavedReply[];
        teamMembers?: WorkspaceTeamMember[];
      };
      if (data.ok) {
        setSavedReplies(data.replies || []);
        setTeamMembers(data.teamMembers || []);
      }
    } catch {
      // ignore
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/integrations/meta/inbox/saved-replies", {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { ok?: boolean; replies?: InboxSavedReply[]; teamMembers?: WorkspaceTeamMember[] }) => {
        if (!active || !data.ok) return;
        setSavedReplies(data.replies || []);
        setTeamMembers(data.teamMembers || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  const updateThreadMeta = async (patch: {
    status?: "open" | "pending" | "resolved";
    assignedToUserId?: string | null;
    assignedToName?: string | null;
    tags?: string[];
  }) => {
    if (!activeThread) return;
    setSavingMeta(true);
    try {
      const res = await fetch(
        `/api/integrations/meta/inbox/${encodeURIComponent(activeThread.id)}/meta`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      if (res.ok) {
        const updated: SerializedInboxThread = {
          ...activeThread,
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.assignedToUserId !== undefined
            ? {
                assignedToUserId: patch.assignedToUserId,
                assignedToName: patch.assignedToName ?? null,
              }
            : {}),
          ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
        };
        setActiveThread(updated);
        setThreads((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveCurrentAsTemplate = async () => {
    if (!replyText.trim() || !newReplyTitle.trim()) return;
    try {
      const res = await fetch("/api/integrations/meta/inbox/saved-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newReplyTitle.trim(),
          body: replyText.trim(),
        }),
      });
      if (res.ok) {
        setNewReplyTitle("");
        await loadSavedRepliesAndTeam();
      }
    } catch {
      // ignore
    }
  };

  const loadThreads = useCallback(
    async (opts?: { sync?: boolean; silent?: boolean }) => {
      if (!open || !connectionId) return;
      if (opts?.sync) setSyncing(true);
      if (!opts?.silent) setLoadingThreads(true);
      try {
        const params = new URLSearchParams();
        params.set("filter", filterBucket);
        params.set("connectionId", connectionId);
        if (unreadOnly) params.set("unreadOnly", "1");
        if (search.trim()) params.set("search", search.trim());
        if (opts?.sync) params.set("sync", "1");

        const res = await fetch(
          `/api/integrations/meta/inbox?${params.toString()}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          threads?: SerializedInboxThread[];
          warnings?: string[];
          error?: string;
        };
        if (!res.ok) {
          if (!opts?.silent) {
            setErrorMsg(data.error || "Failed to load direct messages.");
          }
          return;
        }
        const list = data.threads || [];
        setThreads(list);
        if (data.warnings?.length) setWarnings(data.warnings);
        window.dispatchEvent(new Event("adstudiox:inbox-changed"));

        if (!selectedIdRef.current && list.length > 0) {
          setSelectedThreadId(list[0].id);
        }
      } catch {
        if (!opts?.silent) {
          setErrorMsg("Network error loading messages.");
        }
      } finally {
        if (opts?.sync) setSyncing(false);
        if (!opts?.silent) setLoadingThreads(false);
      }
    },
    [open, connectionId, filterBucket, unreadOnly, search]
  );

  const loadThreadMessages = useCallback(
    async (threadId: string, opts?: { markRead?: boolean; silent?: boolean }) => {
      if (!opts?.silent) setLoadingMessages(true);
      try {
        const markRead = opts?.markRead !== false ? "1" : "0";
        const res = await fetch(
          `/api/integrations/meta/inbox/${encodeURIComponent(
            threadId
          )}?markRead=${markRead}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          thread?: SerializedInboxThread;
          messages?: SerializedInboxMessage[];
          error?: string;
        };
        if (!res.ok || !data.thread) return;
        const thread = data.thread;
        setActiveThread(thread);
        setMessages(data.messages || []);
        setThreads((prev) => prev.map((t) => (t.id === thread.id ? thread : t)));
        if (markRead === "1") {
          window.dispatchEvent(new Event("adstudiox:inbox-changed"));
        }
      } finally {
        if (!opts?.silent) setLoadingMessages(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void loadThreads({ sync: true });
    });
    return () => {
      active = false;
    };
  }, [open, loadThreads]);

  useEffect(() => {
    if (!open || !selectedThreadId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void loadThreadMessages(selectedThreadId, { markRead: true });
    });
    return () => {
      active = false;
    };
  }, [open, selectedThreadId, loadThreadMessages]);

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void loadThreads({ sync: true, silent: true });
      if (selectedIdRef.current) {
        void loadThreadMessages(selectedIdRef.current, {
          markRead: false,
          silent: true,
        });
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [open, loadThreads, loadThreadMessages]);

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        asset?: {
          id: string;
          originalName: string;
          mediaType: string;
          previewUrl: string;
        };
        error?: string;
      };
      if (!res.ok || !data.asset) {
        setErrorMsg(data.error || "Upload failed.");
        return;
      }
      if (data.asset.mediaType !== "image") {
        setErrorMsg("Only image attachments are supported in DM replies.");
        return;
      }
      setAttachedImage({
        id: data.asset.id,
        originalName: data.asset.originalName,
        previewUrl: data.asset.previewUrl,
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedThreadId || (!replyText.trim() && !attachedImage) || sending) {
      return;
    }
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/integrations/meta/inbox/${encodeURIComponent(selectedThreadId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: replyText.trim(),
            mediaAssetId: attachedImage?.id,
          }),
        }
      );
      const data = (await res.json()) as {
        message?: SerializedInboxMessage;
        error?: string;
      };
      if (!res.ok || !data.message) {
        setErrorMsg(data.error || "Failed to send message.");
        return;
      }
      setReplyText("");
      setAttachedImage(null);
      await loadThreadMessages(selectedThreadId, { markRead: true, silent: true });
      await loadThreads({ sync: false, silent: true });
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } catch {
      setErrorMsg("Network error sending message.");
    } finally {
      setSending(false);
    }
  };

  const handleToggleWebhooks = async () => {
    const next = !showWebhookPanel;
    setShowWebhookPanel(next);
    if (next && !webhookInfo) {
      const res = await fetch("/api/integrations/meta/inbox/subscribe", {
        cache: "no-store",
      }).catch(() => null);
      if (res?.ok) {
        const data = (await res.json()) as WebhookInfo;
        setWebhookInfo(data);
      }
    }
  };

  const handleSubscribe = async () => {
    setSubscribing(true);
    setWebhookStatus(null);
    try {
      const res = await fetch("/api/integrations/meta/inbox/subscribe", {
        method: "POST",
      });
      const data = (await res.json()) as {
        subscribedCount?: number;
        errors?: string[];
        error?: string;
      };
      if (!res.ok) {
        setWebhookStatus(data.error || "Subscription failed.");
        return;
      }
      setWebhookStatus(
        data.errors?.length
          ? `Subscribed ${data.subscribedCount || 0} Page(s): ${data.errors.join(
              " | "
            )}`
          : `Subscribed ${data.subscribedCount || 0} Page(s) for live webhook messages.`
      );
    } finally {
      setSubscribing(false);
    }
  };

  const copyText = async (key: string, val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[82vh] rounded-3xl bg-white border border-orange-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-orange-100 bg-[#FFFBF7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#FFF3E8] border border-orange-200 text-[#EA580C] flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#141210] truncate">
                {platform === "instagram"
                  ? "Instagram Direct Messages"
                  : "Facebook Page Messages"}
              </h2>
              <p className="text-[11px] text-stone-500 truncate">
                {accountUsername ? `@${accountUsername}` : accountName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleWebhooks()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-orange-200/80 text-xs font-medium text-stone-700 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
            >
              <Webhook className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Webhooks</span>
            </button>

            <button
              type="button"
              onClick={() => void loadThreads({ sync: true })}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
              />
              <span>{syncing ? "Syncing..." : "Sync Messages"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close messages"
              className="p-1.5 rounded-xl text-stone-400 hover:text-[#141210] hover:bg-orange-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Webhook Inline Setup */}
        {showWebhookPanel && (
          <div className="px-5 py-3 bg-[#FFF9F4] border-b border-orange-200/70 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#141210]">
                Real-Time Meta Webhook Setup
              </span>
              <button
                type="button"
                disabled={subscribing}
                onClick={() => void handleSubscribe()}
                className="px-3 py-1 rounded-lg bg-[#EA580C] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {subscribing ? "Subscribing..." : "Subscribe Page Webhooks"}
              </button>
            </div>
            {webhookInfo && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 bg-white border border-orange-200/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-stone-400 shrink-0">URL:</span>
                  <input
                    readOnly
                    value={webhookInfo.callbackUrl}
                    className="flex-1 text-[11px] font-mono bg-transparent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText("url", webhookInfo.callbackUrl)}
                    className="text-stone-500 hover:text-[#EA580C] cursor-pointer"
                  >
                    {copiedKey === "url" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 bg-white border border-orange-200/80 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-stone-400 shrink-0">
                    Token:
                  </span>
                  <input
                    readOnly
                    value={webhookInfo.verifyToken}
                    className="flex-1 text-[11px] font-mono bg-transparent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void copyText("tok", webhookInfo.verifyToken)}
                    className="text-stone-500 hover:text-[#EA580C] cursor-pointer"
                  >
                    {copiedKey === "tok" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
            {webhookStatus && (
              <p className="text-[11px] text-emerald-800">{webhookStatus}</p>
            )}
          </div>
        )}

        {(errorMsg || warnings.length > 0) && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
              <span>{errorMsg || warnings[0]}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setWarnings([]);
              }}
              className="font-semibold cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Conversations List */}
          <div className="md:col-span-5 border-r border-orange-100 flex flex-col min-h-0">
            <div className="p-3 border-b border-orange-100 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search people or messages..."
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/80 focus:border-[#EA580C] pl-8 pr-3 py-1.5 text-xs outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setUnreadOnly((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                  unreadOnly
                    ? "bg-[#EA580C] text-white border-[#EA580C]"
                    : "bg-[#FFFBF7] text-stone-600 border-orange-200/80"
                }`}
              >
                Unread
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-orange-100/70">
              {loadingThreads && threads.length === 0 ? (
                <div className="p-8 flex items-center justify-center gap-2 text-xs text-stone-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                  <span>Loading messages...</span>
                </div>
              ) : threads.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-[#141210]">
                    No {platform === "instagram" ? "Instagram DMs" : "Page Messages"} yet
                  </p>
                  <p className="text-[11px] text-stone-500">
                    When customers send direct messages to{" "}
                    {accountUsername ? `@${accountUsername}` : accountName},
                    they will appear here.
                  </p>
                </div>
              ) : (
                threads.map((thread) => (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => {
                      setSelectedThreadId(thread.id);
                      setAttachedImage(null);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      selectedThreadId === thread.id
                        ? "bg-[#FFF3E8] border-l-4 border-l-[#EA580C]"
                        : "hover:bg-[#FFFBF7]"
                    }`}
                  >
                    {thread.participantAvatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thread.participantAvatarUrl}
                        alt={thread.participantName}
                        className="w-9 h-9 rounded-full object-cover border border-orange-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-orange-100 text-[#EA580C] text-xs font-bold flex items-center justify-center shrink-0">
                        {initialsOf(thread.participantName)}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141210] truncate">
                          {thread.participantName}
                        </span>
                        <span className="text-[10px] text-stone-400 shrink-0">
                          {formatRelTime(thread.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-[11px] text-stone-500 truncate">
                          {thread.lastMessageText || "(Attachment)"}
                        </p>
                        {thread.unreadCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EA580C] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {thread.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Active Chat Pane */}
          <div className="md:col-span-7 flex flex-col min-h-0">
            {!activeThread ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-stone-400">
                {loadingMessages ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#EA580C]" />
                ) : (
                  <p>Select a conversation to view and reply.</p>
                )}
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-orange-100 bg-[#FFFBF7] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#141210] truncate">
                        {activeThread.participantName}
                        {activeThread.participantUsername &&
                          ` (@${activeThread.participantUsername})`}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        activeThread.canReplyWithinWindow
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-red-50 text-red-700 border-red-200"
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {activeThread.canReplyWithinWindow
                        ? "24h Window Open"
                        : "24h Window Closed"}
                    </span>
                  </div>

                  {/* Status, Assignee, and Tags */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <select
                      aria-label="Conversation status"
                      disabled={savingMeta}
                      value={activeThread.status ?? "open"}
                      onChange={(e) =>
                        void updateThreadMeta({
                          status: e.target.value as "open" | "pending" | "resolved",
                        })
                      }
                      className="rounded-lg border border-orange-200 bg-white px-2 py-1 font-semibold text-[#141210]"
                    >
                      <option value="open">Open</option>
                      <option value="pending">Pending</option>
                      <option value="resolved">Resolved</option>
                    </select>

                    <div className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2 py-1">
                      <UserCheck className="w-3 h-3 text-[#EA580C]" />
                      <select
                        aria-label="Assign conversation"
                        disabled={savingMeta}
                        value={activeThread.assignedToUserId ?? ""}
                        onChange={(e) => {
                          const uid = e.target.value || null;
                          const member = teamMembers.find((m) => m.userId === uid);
                          void updateThreadMeta({
                            assignedToUserId: uid,
                            assignedToName: member?.name ?? null,
                          });
                        }}
                        className="bg-transparent font-medium text-[#141210] outline-none"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.name} ({m.role})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {(activeThread.tags ?? []).map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-semibold text-[#EA580C]"
                        >
                          <Tag className="w-2.5 h-2.5" />
                          {t}
                          <button
                            type="button"
                            onClick={() =>
                              void updateThreadMeta({
                                tags: (activeThread.tags ?? []).filter((x) => x !== t),
                              })
                            }
                            className="hover:text-red-600 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && tagInput.trim()) {
                            e.preventDefault();
                            const next = Array.from(
                              new Set([...(activeThread.tags ?? []), tagInput.trim()])
                            );
                            setTagInput("");
                            void updateThreadMeta({ tags: next });
                          }
                        }}
                        placeholder="+ tag"
                        className="w-16 rounded-lg border border-orange-200/80 bg-white px-2 py-0.5 text-[10px] outline-none focus:w-24 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {messages.map((msg) => {
                    const isSelf = !msg.isIncoming;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isSelf ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs border ${
                            isSelf
                              ? "bg-[#FFF3E8] border-orange-200 text-[#141210]"
                              : "bg-[#FFFBF7] border-stone-200 text-[#141210]"
                          }`}
                        >
                          {msg.text && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.text}
                            </p>
                          )}
                          {msg.attachments.map((att, idx) =>
                            att.url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={`${msg.id}-${idx}`}
                                src={att.url}
                                alt={att.type}
                                className="mt-2 max-h-48 rounded-xl border border-orange-200/70"
                              />
                            ) : null
                          )}
                          <div className="mt-1 text-[10px] text-stone-400">
                            {formatRelTime(msg.sentAt)} · {msg.status}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={(e) => void handleSend(e)}
                  className="p-3 border-t border-orange-100 bg-[#FFFBF7] space-y-2"
                >
                  {attachedImage && (
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white border border-orange-200 text-xs">
                      <span className="truncate text-[11px]">
                        {attachedImage.originalName}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAttachedImage(null)}
                        className="text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {!activeThread.canReplyWithinWindow && (
                    <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                      Meta&apos;s 24-hour messaging window has expired until this
                      user replies again.
                    </p>
                  )}

                  {showSavedReplies && (
                    <div className="rounded-xl border border-orange-200 bg-white p-2.5 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#141210]">
                          Saved Replies
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSavedReplies(false)}
                          className="text-stone-400 hover:text-stone-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {savedReplies.length === 0 ? (
                        <p className="text-stone-500 text-[10px]">
                          No saved replies yet. Type a reply below and save it as a template.
                        </p>
                      ) : (
                        <div className="max-h-28 overflow-y-auto space-y-1">
                          {savedReplies.map((sr) => (
                            <button
                              key={sr.id}
                              type="button"
                              onClick={() => {
                                setReplyText(sr.body);
                                setShowSavedReplies(false);
                              }}
                              className="w-full text-left rounded-lg border border-orange-100 hover:border-[#EA580C] px-2.5 py-1.5 cursor-pointer"
                            >
                              <div className="font-semibold text-[#141210]">
                                {sr.title}
                              </div>
                              <div className="text-[10px] text-stone-500 truncate">
                                {sr.body}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      {replyText.trim() && (
                        <div className="flex items-center gap-1.5 pt-1 border-t border-orange-100">
                          <input
                            type="text"
                            value={newReplyTitle}
                            onChange={(e) => setNewReplyTitle(e.target.value)}
                            placeholder="Template title..."
                            className="flex-1 rounded-lg border border-orange-200 px-2 py-1 text-[10px] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveCurrentAsTemplate()}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#EA580C] px-2.5 py-1 text-[10px] font-semibold text-white cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Save
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSavedReplies((v) => !v)}
                      title="Saved Replies"
                      className="p-2 rounded-xl bg-white border border-orange-200/80 text-stone-600 hover:border-[#EA580C] hover:text-[#EA580C] cursor-pointer"
                    >
                      <BookmarkCheck className="w-4 h-4" />
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleAttachImage(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImage || !activeThread.canReplyWithinWindow}
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach image"
                      className="p-2 rounded-xl bg-white border border-orange-200/80 text-stone-600 hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ImagePlus className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={sending || !activeThread.canReplyWithinWindow}
                      placeholder={
                        platform === "instagram"
                          ? "Write an Instagram DM..."
                          : "Write a Facebook Page reply..."
                      }
                      className="flex-1 rounded-xl bg-white border border-orange-200/80 focus:border-[#EA580C] px-3 py-2 text-xs outline-none disabled:bg-stone-100"
                    />
                    <button
                      type="submit"
                      disabled={
                        sending ||
                        (!replyText.trim() && !attachedImage) ||
                        !activeThread.canReplyWithinWindow
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {sending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

