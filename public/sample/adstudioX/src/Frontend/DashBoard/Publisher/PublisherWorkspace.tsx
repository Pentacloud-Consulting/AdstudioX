"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crop,
  ExternalLink,
  FileText,
  Film,
  Globe,
  History,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { HydratedScheduledPost } from "@/Backend/Publisher/scheduler";
import SideBar, {
  DashboardNavId,
} from "@/Frontend/DashBoard/Components/Side Bar";
import TopBar from "@/Frontend/DashBoard/Components/Top Bar";
import {
  MediaSourceChoiceModal,
  SaveToAssetsPromptModal,
  type PendingAssetsPromptItem,
} from "@/Frontend/Popup Messages/Assets popup";
import CropImageModal from "./Tools/Crop image";
import BestTimeSuggestions from "./sections/BestTimeSuggestions";

type Platform = "facebook" | "instagram";
type PlatformScope = "both" | "facebook" | "instagram";

interface SessionUser {
  email: string;
  name: string;
  role: string;
  company: string;
  workspaceName?: string;
}

interface ConnectedAccount {
  id: string;
  platform: Platform;
  authMethod: string;
  externalAccountId: string;
  accountName: string;
  username?: string;
  pictureUrl?: string;
  linkedPageName?: string;
  status: "connected" | "expired" | "revoked" | "disconnected";
  lastError?: string | null;
}

interface MediaAsset {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: "image" | "video";
  previewUrl: string;
  createdAt: string;
}

interface DraftItem {
  id: string;
  title: string;
  content: string;
  targetPlatforms: Platform[];
  selectedConnectionIds: string[];
  mediaAssets: MediaAsset[];
  createdAt: string;
  updatedAt: string;
}

interface PublishRecordItem {
  id: string;
  batchId: string;
  connectionId: string;
  platform: Platform;
  externalAccountId: string;
  accountName: string;
  content: string;
  mediaRefs: string[];
  metaPostId?: string | null;
  postUrl?: string | null;
  status: "pending" | "processing" | "published" | "failed";
  errorCode?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  publishedAt?: string | null;
}

interface PublishBatchItem {
  id: string;
  idempotencyKey: string;
  draftId?: string | null;
  content: string;
  mediaAssetIds: string[];
  status: "processing" | "succeeded" | "partial" | "failed";
  createdAt: string;
  completedAt?: string | null;
  records: PublishRecordItem[];
}

function PlatformBadgeIcon({ platform }: { platform: Platform }) {
  if (platform === "facebook") {
    return (
      <span className="w-6 h-6 rounded-lg bg-[#1877F2] text-white inline-flex items-center justify-center text-xs font-bold shrink-0">
        f
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-lg bg-gradient-to-tr from-[#FD5949] via-[#D6249F] to-[#285AEB] text-white inline-flex items-center justify-center text-[10px] font-bold shrink-0">
      IG
    </span>
  );
}

const TIMEZONE_OPTIONS = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function getScheduleStatusPillClass(status: HydratedScheduledPost["status"]): string {
  switch (status) {
    case "published":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "publishing":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "partial":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "failed":
      return "bg-red-50 text-red-700 border-red-200";
    case "cancelled":
      return "bg-stone-100 text-stone-600 border-stone-200";
    default:
      return "bg-[#FFF9F4] text-[#EA580C] border-orange-200";
  }
}

export default function PublisherWorkspace() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Workspace data
  const [connections, setConnections] = useState<ConnectedAccount[]>([]);
  const [databaseConfigured, setDatabaseConfigured] = useState(true);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [history, setHistory] = useState<PublishBatchItem[]>([]);
  const [scheduledPosts, setScheduledPosts] = useState<HydratedScheduledPost[]>(
    []
  );
  const [loadingWorkspaceData, setLoadingWorkspaceData] = useState(true);

  // Composer state
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null
  );
  const [draftTitle, setDraftTitle] = useState("");
  const [platformScope, setPlatformScope] = useState<PlatformScope>("facebook");
  const [selectedConnectionIds, setSelectedConnectionIds] = useState<string[]>(
    []
  );
  const [content, setContent] = useState("");
  const [customizeCaptions, setCustomizeCaptions] = useState(false);
  const [fbCustomContent, setFbCustomContent] = useState("");
  const [igCustomContent, setIgCustomContent] = useState("");
  const [fbPostFormat, setFbPostFormat] = useState<
    "post" | "photo" | "album" | "video"
  >("post");
  const [igPostFormat, setIgPostFormat] = useState<
    "post" | "carousel" | "reel"
  >("post");
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [previewTab, setPreviewTab] = useState<Platform>("facebook");
  const [igCarouselIdx, setIgCarouselIdx] = useState(0);
  const [activeBottomTab, setActiveBottomTab] = useState<
    "history" | "scheduled" | "drafts"
  >("history");

  // Scheduling controls
  const [showSchedulePanel, setShowSchedulePanel] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("10:00");
  const [scheduleTimezone, setScheduleTimezone] = useState("UTC");
  const [scheduling, setScheduling] = useState(false);
  const [scheduleBusyId, setScheduleBusyId] = useState<string | null>(null);

  // Action states
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [showMediaSourceChoice, setShowMediaSourceChoice] = useState(false);
  const [pendingAssetsPrompt, setPendingAssetsPrompt] = useState<
    PendingAssetsPromptItem[]
  >([]);
  const [savingToAssets, setSavingToAssets] = useState(false);
  const [templateRatio, setTemplateRatio] = useState<string | null>(null);
  const templateCssAspectRatio = useMemo(() => {
    if (!templateRatio) return undefined;
    const parts = templateRatio.split(":").map((n) => Number(n.trim()));
    if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
      return `${parts[0]} / ${parts[1]}`;
    }
    return undefined;
  }, [templateRatio]);
  const [cropTarget, setCropTarget] = useState<{
    file?: File;
    imageUrl?: string;
    fileName?: string;
    replaceAssetId?: string;
  } | null>(null);
  const [showAssetsPicker, setShowAssetsPicker] = useState(false);
  const [loadingLibraryAssets, setLoadingLibraryAssets] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<
    Array<{
      id: string;
      kind: "image" | "video" | "gif";
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      previewUrl: string;
      createdAt: string;
    }>
  >([]);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [latestBatch, setLatestBatch] = useState<PublishBatchItem | null>(null);

  // Idempotency key resets whenever user modifies content/selection/media after a publish attempt
  const idempotencyKeyRef = useRef<string>("");

  const createUniqueKey = (): string =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const regenerateIdempotencyKey = useCallback(() => {
    idempotencyKeyRef.current = createUniqueKey();
  }, []);

  useEffect(() => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createUniqueKey();
    }
  }, []);

  // Auth gate
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then(async (res) => {
        if (!res.ok) {
          if (active) router.replace("/login");
          return;
        }
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: SessionUser;
        };
        if (active) {
          if (data.authenticated && data.user) {
            setUser(data.user);
            setCheckingAuth(false);
          } else {
            router.replace("/login");
          }
        }
      })
      .catch(() => {
        if (active) router.replace("/login");
      });
    return () => {
      active = false;
    };
  }, [router]);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [connRes, draftsRes, histRes, schedRes] = await Promise.all([
        fetch("/api/integrations/meta/connections", { cache: "no-store" }),
        fetch("/api/publisher/drafts", { cache: "no-store" }),
        fetch("/api/publisher/history", { cache: "no-store" }),
        fetch("/api/publisher/scheduled", { cache: "no-store" }),
      ]);

      if (connRes.ok) {
        const connData = (await connRes.json()) as {
          databaseConfigured?: boolean;
          connections?: ConnectedAccount[];
        };
        setDatabaseConfigured(connData.databaseConfigured !== false);
        const list = connData.connections || [];
        setConnections(list);
      }
      if (draftsRes.ok) {
        const dData = (await draftsRes.json()) as { drafts?: DraftItem[] };
        setDrafts(dData.drafts || []);
      }
      if (histRes.ok) {
        const hData = (await histRes.json()) as {
          batches?: PublishBatchItem[];
        };
        setHistory(hData.batches || []);
      }
      if (schedRes.ok) {
        const sData = (await schedRes.json()) as {
          scheduled?: HydratedScheduledPost[];
        };
        setScheduledPosts(sData.scheduled || []);
      }
    } catch {
      setFeedbackError("Failed to load publisher workspace data.");
    } finally {
      setLoadingWorkspaceData(false);
    }
  }, []);

  useEffect(() => {
    if (checkingAuth || !user) return;
    let active = true;
    Promise.all([
      fetch("/api/integrations/meta/connections", { cache: "no-store" }),
      fetch("/api/publisher/drafts", { cache: "no-store" }),
      fetch("/api/publisher/history", { cache: "no-store" }),
      fetch("/api/publisher/scheduled", { cache: "no-store" }),
    ])
      .then(async ([connRes, draftsRes, histRes, schedRes]) => {
        if (!active) return;
        let loadedConnections: ConnectedAccount[] = [];
        if (connRes.ok) {
          const connData = (await connRes.json()) as {
            databaseConfigured?: boolean;
            connections?: ConnectedAccount[];
          };
          setDatabaseConfigured(connData.databaseConfigured !== false);
          loadedConnections = connData.connections || [];
          setConnections(loadedConnections);
        }
        if (draftsRes.ok) {
          const dData = (await draftsRes.json()) as { drafts?: DraftItem[] };
          setDrafts(dData.drafts || []);
        }
        if (histRes.ok) {
          const hData = (await histRes.json()) as {
            batches?: PublishBatchItem[];
          };
          setHistory(hData.batches || []);
        }
        if (schedRes.ok) {
          const sData = (await schedRes.json()) as {
            scheduled?: HydratedScheduledPost[];
          };
          setScheduledPosts(sData.scheduled || []);
        }

        const activeFb = loadedConnections.filter(
          (c) => c.platform === "facebook" && c.status === "connected"
        );
        const activeIg = loadedConnections.filter(
          (c) => c.platform === "instagram" && c.status === "connected"
        );

        let initialScope: PlatformScope =
          activeFb.length > 0
            ? "facebook"
            : activeIg.length > 0
            ? "instagram"
            : "both";

        if (typeof window !== "undefined") {
          const browserTz =
            Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
          const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
          const defaultDate = tomorrow.toISOString().slice(0, 10);
          setScheduleDate((prev) => prev || defaultDate);
          setScheduleTimezone((prev) =>
            prev === "UTC" && browserTz ? browserTz : prev
          );

          const params = new URLSearchParams(window.location.search);
          const prefillCaption = params.get("caption");
          if (prefillCaption) {
            setContent((prev) => prev || prefillCaption);
          }
          const prefillRatio = params.get("ratio");
          if (prefillRatio) {
            setTemplateRatio(prefillRatio);
          }
          const prefillPlatform = params.get("platform");
          if (prefillPlatform === "instagram" && activeIg.length > 0) {
            initialScope = "instagram";
          } else if (prefillPlatform === "facebook" && activeFb.length > 0) {
            initialScope = "facebook";
          } else if (prefillPlatform === "multi" && activeFb.length > 0 && activeIg.length > 0) {
            initialScope = "both";
          }
          if (params.get("schedule") === "1") {
            setShowSchedulePanel(true);
          }
          if (params.get("tab") === "scheduled") {
            setActiveBottomTab("scheduled");
          }
        }

        setPlatformScope(initialScope);
        setPreviewTab(initialScope === "instagram" ? "instagram" : "facebook");
        setSelectedConnectionIds((prev) => {
          if (prev.length > 0) return prev;
          if (initialScope === "facebook" && activeFb.length > 0) {
            return [activeFb[0].id];
          }
          if (initialScope === "instagram" && activeIg.length > 0) {
            return [activeIg[0].id];
          }
          return [];
        });
      })
      .catch(() => {
        if (active) setFeedbackError("Failed to load publisher workspace data.");
      })
      .finally(() => {
        if (active) setLoadingWorkspaceData(false);
      });
    return () => {
      active = false;
    };
  }, [checkingAuth, user]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };

  const handleSidebarNav = (id: DashboardNavId) => {
    if (id === "publisher") return;
    if (id === "dashboard") {
      router.push("/dashboard");
      return;
    }
    router.push(`/dashboard?tab=${encodeURIComponent(id)}`);
  };

  const connectedFbAccounts = useMemo(
    () =>
      connections.filter(
        (c) => c.platform === "facebook" && c.status === "connected"
      ),
    [connections]
  );

  const connectedIgAccounts = useMemo(
    () =>
      connections.filter(
        (c) => c.platform === "instagram" && c.status === "connected"
      ),
    [connections]
  );

  const visibleConnections = useMemo(() => {
    return connections.filter((c) => {
      if (c.status !== "connected") return false;
      if (platformScope !== "both" && c.platform !== platformScope) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.accountName.toLowerCase().includes(q) ||
        (c.username || "").toLowerCase().includes(q)
      );
    });
  }, [connections, platformScope, searchQuery]);

  const effectiveFbCaption =
    platformScope === "both" && customizeCaptions ? fbCustomContent : content;
  const effectiveIgCaption =
    platformScope === "both" && customizeCaptions ? igCustomContent : content;

  const selectedAccounts = useMemo(() => {
    const idSet = new Set(selectedConnectionIds);
    return connections.filter((c) => idSet.has(c.id) && c.status === "connected");
  }, [connections, selectedConnectionIds]);

  const hasFacebookSelected = selectedAccounts.some(
    (a) => a.platform === "facebook"
  );
  const hasInstagramSelected = selectedAccounts.some(
    (a) => a.platform === "instagram"
  );

  const safeCarouselIdx =
    mediaAssets.length === 0
      ? 0
      : Math.min(igCarouselIdx, mediaAssets.length - 1);

  const handleScopeChange = (scope: PlatformScope) => {
    setPlatformScope(scope);
    if (scope === "facebook") {
      setPreviewTab("facebook");
      setCustomizeCaptions(false);
    } else if (scope === "instagram") {
      setPreviewTab("instagram");
      setCustomizeCaptions(false);
    } else {
      setPreviewTab(connectedFbAccounts.length > 0 ? "facebook" : "instagram");
      if (customizeCaptions) {
        setFbCustomContent((prev) => prev || content);
        setIgCustomContent((prev) => prev || content);
      }
    }
    regenerateIdempotencyKey();
    if (scope !== "both") {
      const targetPool =
        scope === "facebook" ? connectedFbAccounts : connectedIgAccounts;
      const allowedIds = new Set(targetPool.map((c) => c.id));
      setSelectedConnectionIds((prev) => {
        const kept = prev.filter((id) => allowedIds.has(id));
        if (kept.length > 0) return kept;
        return targetPool.length > 0 ? [targetPool[0].id] : [];
      });
    } else {
      setSelectedConnectionIds((prev) => {
        if (prev.length >= 2) return prev;
        const next: string[] = [];
        if (connectedFbAccounts[0]) next.push(connectedFbAccounts[0].id);
        if (connectedIgAccounts[0]) next.push(connectedIgAccounts[0].id);
        return next.length > 0 ? next : prev;
      });
    }
  };

  const toggleConnection = (id: string) => {
    regenerateIdempotencyKey();
    setSelectedConnectionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const validationIssues = useMemo(() => {
    const issues: string[] = [];
    if (selectedAccounts.length === 0) {
      issues.push(
        platformScope === "facebook"
          ? "Select a connected Facebook Page."
          : platformScope === "instagram"
          ? "Select a connected Instagram Business account."
          : "Select at least one connected Facebook or Instagram account."
      );
    }

    const videos = mediaAssets.filter((m) => m.mediaType === "video");
    const images = mediaAssets.filter((m) => m.mediaType === "image");

    if (hasFacebookSelected) {
      if (!effectiveFbCaption.trim() && mediaAssets.length === 0) {
        issues.push("Facebook requires either post text or uploaded media.");
      }
      if (videos.length > 1) {
        issues.push("Facebook supports only 1 video per post.");
      }
      if (videos.length === 1 && images.length > 0) {
        issues.push(
          "Facebook cannot mix video and images in a single feed post."
        );
      }
      if (images.length > 10) {
        issues.push("Facebook supports up to 10 images per post.");
      }
    }

    if (hasInstagramSelected) {
      if (mediaAssets.length === 0) {
        issues.push(
          "Instagram does not support text-only posts. Upload at least one image or video."
        );
      }
      if (
        platformScope === "instagram" &&
        igPostFormat === "reel" &&
        videos.length !== 1
      ) {
        issues.push("Instagram Reels require a single MP4 or MOV video upload.");
      }
      if (
        platformScope === "instagram" &&
        igPostFormat === "carousel" &&
        mediaAssets.length < 2
      ) {
        issues.push("Instagram Carousels require at least 2 images or videos.");
      }
      if (mediaAssets.length > 10) {
        issues.push("Instagram carousels support a maximum of 10 media items.");
      }
      if (effectiveIgCaption.length > 2200) {
        issues.push("Instagram captions cannot exceed 2,200 characters.");
      }
      const oversizedIgImg = images.find((img) => img.sizeBytes > 8 * 1024 * 1024);
      if (oversizedIgImg) {
        issues.push(
          `Image "${oversizedIgImg.originalName}" exceeds Instagram's 8 MB limit.`
        );
      }
    }

    return issues;
  }, [
    selectedAccounts,
    platformScope,
    hasFacebookSelected,
    hasInstagramSelected,
    effectiveFbCaption,
    effectiveIgCaption,
    igPostFormat,
    mediaAssets,
  ]);

  const uploadMediaFiles = async (files: File[], replaceAssetId?: string) => {
    if (files.length === 0) return;
    setUploadingMedia(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      const form = new FormData();
      form.append("inAssetsLibrary", "false");
      files.forEach((file) => form.append("files", file));
      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        assets?: MediaAsset[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedbackError(data.error || "Media upload failed.");
        return;
      }
      regenerateIdempotencyKey();
      const uploadedList = data.assets || [];
      if (replaceAssetId && uploadedList[0]) {
        setMediaAssets((prev) =>
          prev.map((m) => (m.id === replaceAssetId ? uploadedList[0] : m))
        );
      } else {
        setMediaAssets((prev) => [...prev, ...uploadedList]);
      }
      if (uploadedList.length > 0) {
        setPendingAssetsPrompt(
          uploadedList.map((a) => ({
            id: a.id,
            originalName: a.originalName,
            mimeType: a.mimeType,
            mediaType: a.mediaType,
            previewUrl: a.previewUrl,
          }))
        );
      }
    } catch {
      setFeedbackError("Network error while uploading media.");
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleUploadFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (
      files.length === 1 &&
      files[0].type.startsWith("image/") &&
      files[0].type !== "image/gif"
    ) {
      setCropTarget({ file: files[0] });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }
    void uploadMediaFiles(files);
  };

  const moveMedia = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= mediaAssets.length) return;
    regenerateIdempotencyKey();
    setMediaAssets((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeMedia = (id: string) => {
    regenerateIdempotencyKey();
    setMediaAssets((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveUploadedToAssets = async () => {
    if (pendingAssetsPrompt.length === 0) return;
    setSavingToAssets(true);
    try {
      const res = await fetch("/api/creative/assets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetIds: pendingAssetsPrompt.map((item) => item.id),
        }),
      });
      if (res.ok) {
        setFeedbackSuccess("Saved to your Creative Studio → Assets Library as well.");
      }
    } catch {
      // keep UI responsive
    } finally {
      setSavingToAssets(false);
      setPendingAssetsPrompt([]);
    }
  };

  const handleKeepForPostOnly = () => {
    setPendingAssetsPrompt([]);
  };

  const openAssetsPicker = async () => {
    setShowAssetsPicker(true);
    setLoadingLibraryAssets(true);
    try {
      const res = await fetch("/api/creative/assets?kind=all", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        assets?: Array<{
          id: string;
          kind: "image" | "video" | "gif";
          originalName: string;
          mimeType: string;
          sizeBytes: number;
          previewUrl: string;
          createdAt: string;
        }>;
      };
      if (res.ok && data.ok) {
        setLibraryAssets(data.assets ?? []);
      }
    } catch {
      // keep modal responsive
    } finally {
      setLoadingLibraryAssets(false);
    }
  };

  const attachFromAssetsLibrary = (item: {
    id: string;
    kind: "image" | "video" | "gif";
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    previewUrl: string;
    createdAt: string;
  }) => {
    const mapped: MediaAsset = {
      id: item.id,
      originalName: item.originalName,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      mediaType: item.kind === "video" ? "video" : "image",
      previewUrl: item.previewUrl,
      createdAt: item.createdAt,
    };
    setMediaAssets((prev) => {
      if (prev.some((m) => m.id === mapped.id)) return prev;
      return [...prev, mapped].slice(0, 10);
    });
    setShowAssetsPicker(false);
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const platforms = Array.from(
        new Set(selectedAccounts.map((a) => a.platform))
      );
      const savedContent =
        platformScope === "both" && customizeCaptions
          ? fbCustomContent || igCustomContent || content
          : content;
      const endpoint = editingDraftId
        ? `/api/publisher/drafts/${editingDraftId}`
        : "/api/publisher/drafts";
      const method = editingDraftId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle,
          content: savedContent,
          targetPlatforms: platforms,
          selectedConnectionIds,
          mediaAssetIds: mediaAssets.map((m) => m.id),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        draft?: DraftItem;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.draft) {
        setFeedbackError(data.error || "Failed to save draft.");
        return;
      }

      setEditingDraftId(data.draft.id);
      setFeedbackSuccess("Draft saved to your workspace.");
      await loadWorkspaceData();
    } catch {
      setFeedbackError("Network error saving draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleLoadDraft = (draft: DraftItem) => {
    regenerateIdempotencyKey();
    const activeConnectionIds = new Set(connections.map((c) => c.id));
    const filteredIds = draft.selectedConnectionIds.filter((id) =>
      activeConnectionIds.has(id)
    );
    const platformsPresent = new Set(
      connections.filter((c) => filteredIds.includes(c.id)).map((c) => c.platform)
    );
    if (platformsPresent.size === 1) {
      const only = Array.from(platformsPresent)[0];
      setPlatformScope(only);
      setPreviewTab(only);
    } else if (platformsPresent.size > 1) {
      setPlatformScope("both");
    }
    setCustomizeCaptions(false);
    setEditingDraftId(draft.id);
    setDraftTitle(draft.title);
    setContent(draft.content);
    setSelectedConnectionIds(filteredIds);
    setMediaAssets(draft.mediaAssets);
    setFeedbackError(null);
    setFeedbackSuccess(`Loaded draft "${draft.title}".`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      const res = await fetch(`/api/publisher/drafts/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (editingDraftId === id) setEditingDraftId(null);
        await loadWorkspaceData();
      }
    } catch {
      setFeedbackError("Failed to delete draft.");
    }
  };

  const handlePublishNow = async () => {
    if (validationIssues.length > 0) {
      setFeedbackError(validationIssues[0]);
      return;
    }

    setPublishing(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setLatestBatch(null);

    try {
      const res = await fetch("/api/publisher/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          draftId: editingDraftId,
          content:
            platformScope === "both" && customizeCaptions
              ? fbCustomContent || igCustomContent || content
              : content,
          platformContents:
            platformScope === "both" && customizeCaptions
              ? {
                  facebook: fbCustomContent,
                  instagram: igCustomContent,
                }
              : undefined,
          selectedConnectionIds,
          mediaAssetIds: mediaAssets.map((m) => m.id),
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        deduplicated?: boolean;
        batch?: PublishBatchItem;
        error?: string;
      };

      if (!data.batch) {
        setFeedbackError(data.error || "Publishing failed.");
        return;
      }

      setLatestBatch(data.batch);
      if (data.batch.status === "succeeded") {
        setFeedbackSuccess(
          data.deduplicated
            ? "Duplicate publish prevented — showing existing publishing result."
            : "Published successfully to all selected accounts."
        );
      } else if (data.batch.status === "partial") {
        setFeedbackSuccess(
          "Partially published: check per-account results below for details."
        );
      } else {
        setFeedbackError(
          "Publishing failed for selected accounts. Review the error details below."
        );
      }

      await loadWorkspaceData();
    } catch {
      setFeedbackError("Network error while publishing to Meta.");
    } finally {
      setPublishing(false);
    }
  };

  const hasActiveScheduledJobs = scheduledPosts.some(
    (s) => s.status === "scheduled" || s.status === "publishing"
  );

  // Poll live status every 15s while workspace has pending or in-flight scheduled posts
  useEffect(() => {
    if (checkingAuth || !user || !hasActiveScheduledJobs) return;
    const timer = setInterval(() => {
      loadWorkspaceData();
    }, 15_000);
    return () => clearInterval(timer);
  }, [checkingAuth, user, hasActiveScheduledJobs, loadWorkspaceData]);

  const handleSchedulePost = async () => {
    if (validationIssues.length > 0) {
      setFeedbackError(validationIssues[0]);
      return;
    }
    if (!scheduleDate || !scheduleTime) {
      setFeedbackError("Please choose both a future scheduled date and time.");
      return;
    }

    setScheduling(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      const endpoint = editingScheduleId
        ? `/api/publisher/scheduled/${editingScheduleId}`
        : "/api/publisher/scheduled";
      const method = editingScheduleId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingScheduleId ? { action: "edit" } : {}),
          title: draftTitle.trim() || undefined,
          content:
            platformScope === "both" && customizeCaptions
              ? fbCustomContent || igCustomContent || content
              : content,
          selectedConnectionIds,
          mediaAssetIds: mediaAssets.map((m) => m.id),
          localDate: scheduleDate,
          localTime: scheduleTime,
          timezone: scheduleTimezone,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        scheduledPost?: HydratedScheduledPost;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedbackError(data.error || "Failed to save scheduled post.");
        return;
      }

      setFeedbackSuccess(
        editingScheduleId
          ? `Schedule updated for ${scheduleDate} at ${scheduleTime} (${scheduleTimezone}).`
          : `Post scheduled for ${scheduleDate} at ${scheduleTime} (${scheduleTimezone}).`
      );
      setEditingScheduleId(null);
      setShowSchedulePanel(false);
      setActiveBottomTab("scheduled");
      await loadWorkspaceData();
    } catch {
      setFeedbackError("Network error saving scheduled post.");
    } finally {
      setScheduling(false);
    }
  };

  const handleLoadScheduledForEdit = (item: HydratedScheduledPost) => {
    regenerateIdempotencyKey();
    const activeConnectionIds = new Set(connections.map((c) => c.id));
    const filteredIds = item.selectedConnectionIds.filter((id) =>
      activeConnectionIds.has(id)
    );
    const platformsPresent = new Set(
      connections.filter((c) => filteredIds.includes(c.id)).map((c) => c.platform)
    );
    if (platformsPresent.size === 1) {
      const only = Array.from(platformsPresent)[0];
      setPlatformScope(only);
      setPreviewTab(only);
    } else if (platformsPresent.size > 1) {
      setPlatformScope("both");
    }
    setCustomizeCaptions(false);
    setEditingDraftId(null);
    setEditingScheduleId(item.id);
    setDraftTitle(item.title);
    setContent(item.content);
    setSelectedConnectionIds(filteredIds);
    setMediaAssets(item.mediaAssets);
    setScheduleDate(item.localDate);
    setScheduleTime(item.localTime);
    setScheduleTimezone(item.timezone || "UTC");
    setShowSchedulePanel(true);
    setFeedbackError(null);
    setFeedbackSuccess(
      `Loaded "${item.title}" for editing & rescheduling.`
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelScheduled = async (id: string) => {
    setScheduleBusyId(id);
    setFeedbackError(null);
    try {
      const res = await fetch(`/api/publisher/scheduled/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedbackError(data.error || "Failed to cancel scheduled post.");
        return;
      }
      setFeedbackSuccess("Scheduled post cancelled.");
      await loadWorkspaceData();
    } catch {
      setFeedbackError("Network error cancelling scheduled post.");
    } finally {
      setScheduleBusyId(null);
    }
  };

  const handleRetryScheduled = async (id: string) => {
    setScheduleBusyId(id);
    setFeedbackError(null);
    try {
      const res = await fetch(`/api/publisher/scheduled/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        scheduledPost?: HydratedScheduledPost;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedbackError(data.error || "Retry failed.");
        return;
      }
      if (data.scheduledPost?.status === "published") {
        setFeedbackSuccess("Scheduled post published successfully on retry.");
      } else {
        setFeedbackError(
          data.scheduledPost?.lastError ||
            "Retry completed with errors. Check item details below."
        );
      }
      await loadWorkspaceData();
    } catch {
      setFeedbackError("Network error retrying scheduled post.");
    } finally {
      setScheduleBusyId(null);
    }
  };

  const handleDeleteScheduled = async (id: string) => {
    setScheduleBusyId(id);
    setFeedbackError(null);
    try {
      const res = await fetch(`/api/publisher/scheduled/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (editingScheduleId === id) {
          setEditingScheduleId(null);
        }
        await loadWorkspaceData();
      }
    } catch {
      setFeedbackError("Network error removing scheduled post.");
    } finally {
      setScheduleBusyId(null);
    }
  };

  const handleResetComposer = () => {
    regenerateIdempotencyKey();
    setEditingDraftId(null);
    setEditingScheduleId(null);
    setDraftTitle("");
    setContent("");
    setCustomizeCaptions(false);
    setFbCustomContent("");
    setIgCustomContent("");
    setMediaAssets([]);
    setShowSchedulePanel(false);
    setLatestBatch(null);
    setFeedbackError(null);
    setFeedbackSuccess(null);
  };

  if (checkingAuth || !user) {
    return (
      <div className="min-h-screen w-full bg-[#FFFDF9] flex flex-col items-center justify-center gap-3 font-sans text-[#141210]">
        <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin" />
        <span className="text-xs font-medium text-stone-500">
          Loading adstudioX Publisher...
        </span>
      </div>
    );
  }

  const fbPreviewAccount =
    selectedAccounts.find((a) => a.platform === "facebook") ||
    connections.find((c) => c.platform === "facebook");
  const igPreviewAccount =
    selectedAccounts.find((a) => a.platform === "instagram") ||
    connections.find((c) => c.platform === "instagram");

  const filteredHistory = history.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      b.content.toLowerCase().includes(q) ||
      b.records.some((r) => r.accountName.toLowerCase().includes(q))
    );
  });

  const filteredDrafts = drafts.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      d.title.toLowerCase().includes(q) ||
      d.content.toLowerCase().includes(q)
    );
  });

  const filteredScheduled = scheduledPosts.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      s.content.toLowerCase().includes(q) ||
      s.timezone.toLowerCase().includes(q)
    );
  });

  const timezoneOptions = TIMEZONE_OPTIONS.includes(scheduleTimezone)
    ? TIMEZONE_OPTIONS
    : [scheduleTimezone, ...TIMEZONE_OPTIONS];

  return (
    <div className="min-h-screen w-full bg-[#FFFDF9] text-[#141210] font-sans flex">
      <SideBar
        activeNav="publisher"
        onSelectNav={handleSidebarNav}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        userEmail={user.email}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          breadcrumb={["Publisher", "Unified Composer"]}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileOpen(true)}
          userName={user.name}
          userEmail={user.email}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 sm:p-7 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF9F4] border border-orange-200/80 text-[11px] font-semibold text-[#EA580C] mb-2">
                <Sparkles className="w-3 h-3" />
                <span>Meta Graph API v27.0 · {user.workspaceName || user.company}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#141210]">
                {platformScope === "facebook"
                  ? "Facebook Publishing Studio"
                  : platformScope === "instagram"
                  ? "Instagram Publishing Studio"
                  : "Multi-Platform Publishing"}
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 mt-1">
                {platformScope === "facebook"
                  ? "Create, schedule, and preview posts specifically for your connected Facebook Page."
                  : platformScope === "instagram"
                  ? "Publish feed photos, carousels, and Reels tailored for your connected Instagram Professional account."
                  : "Publish simultaneously across connected Facebook Pages and Instagram accounts with optional per-platform captions."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetComposer}
                className="px-3.5 py-2 rounded-xl bg-white border border-orange-200/80 text-xs font-medium text-stone-600 hover:border-[#EA580C] hover:text-[#EA580C] transition-colors cursor-pointer"
              >
                New Post
              </button>
              <Link
                href="/dashboard?tab=meta"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFF9F4] border border-orange-200/80 text-xs font-semibold text-[#141210] hover:border-[#EA580C] hover:text-[#EA580C] transition-colors"
              >
                <span>Manage Connections</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {!databaseConfigured && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
              <strong>Database setup needed:</strong> Configure{" "}
              <code>MONGODB_URI</code> on the server to connect Meta accounts,
              upload media, save drafts, and record publishing history.
            </div>
          )}

          {feedbackError && (
            <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700 flex items-start justify-between gap-3">
              <span className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{feedbackError}</span>
              </span>
              <button
                type="button"
                onClick={() => setFeedbackError(null)}
                className="font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {feedbackSuccess && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{feedbackSuccess}</span>
              </span>
              <button
                type="button"
                onClick={() => setFeedbackSuccess(null)}
                className="font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Horizontal Ribbon Platform Selector (Connected Platforms Only) */}
          {!loadingWorkspaceData &&
          connectedFbAccounts.length === 0 &&
          connectedIgAccounts.length === 0 ? (
            <section className="rounded-[24px] bg-white border border-orange-200/80 p-7 text-center space-y-3 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.12)]">
              <p className="text-sm font-semibold text-[#141210]">
                No Facebook Pages or Instagram Business accounts connected yet
              </p>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                Connect your Meta account under Social Integrations to unlock
                platform-specific publishing studios.
              </p>
              <div className="pt-1">
                <Link
                  href="/dashboard?tab=meta"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm"
                >
                  <span>Connect Meta Account</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </section>
          ) : (
            <section
              aria-label="Select Publishing Platform"
              className="rounded-2xl bg-white border border-orange-200/80 p-2.5 shadow-[0_8px_24px_-16px_rgba(234,88,12,0.16)]"
            >
              <div className="flex flex-wrap items-stretch gap-2.5">
                {connectedFbAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleScopeChange("facebook")}
                    className={`flex-1 min-w-[190px] rounded-xl px-4 py-3 border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      platformScope === "facebook"
                        ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_6px_18px_-10px_rgba(234,88,12,0.35)]"
                        : "bg-[#FFFBF7]/60 border-orange-100 hover:border-orange-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBadgeIcon platform="facebook" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#141210]">
                            Facebook
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Connected
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {connectedFbAccounts.length === 1
                            ? connectedFbAccounts[0].accountName
                            : `${connectedFbAccounts.length} Pages Connected`}
                        </p>
                      </div>
                    </div>
                  </button>
                )}

                {connectedIgAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleScopeChange("instagram")}
                    className={`flex-1 min-w-[190px] rounded-xl px-4 py-3 border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      platformScope === "instagram"
                        ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_6px_18px_-10px_rgba(234,88,12,0.35)]"
                        : "bg-[#FFFBF7]/60 border-orange-100 hover:border-orange-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBadgeIcon platform="instagram" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#141210]">
                            Instagram
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Connected
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {connectedIgAccounts.length === 1
                            ? connectedIgAccounts[0].username
                              ? `@${connectedIgAccounts[0].username}`
                              : connectedIgAccounts[0].accountName
                            : `${connectedIgAccounts.length} Accounts Connected`}
                        </p>
                      </div>
                    </div>
                  </button>
                )}

                {connectedFbAccounts.length > 0 &&
                  connectedIgAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleScopeChange("both")}
                      className={`flex-1 min-w-[200px] rounded-xl px-4 py-3 border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        platformScope === "both"
                          ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_6px_18px_-10px_rgba(234,88,12,0.35)]"
                          : "bg-[#FFFBF7]/60 border-orange-100 hover:border-orange-300"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex -space-x-1.5 shrink-0">
                          <PlatformBadgeIcon platform="facebook" />
                          <PlatformBadgeIcon platform="instagram" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#141210]">
                              Multi-Platform
                            </span>
                            <span className="px-1.5 py-0.5 rounded-full bg-orange-100 text-[#EA580C] text-[9px] font-bold">
                              FB + IG
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 truncate mt-0.5">
                            Publish together &amp; customize captions
                          </p>
                        </div>
                      </div>
                    </button>
                  )}
              </div>
            </section>
          )}

          {/* Main Composer Grid: Tailored Left Editor + Right Live Preview */}
          {(connectedFbAccounts.length > 0 || connectedIgAccounts.length > 0) && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT: Platform-Specific Composer Form */}
            <div className="xl:col-span-7 space-y-5">
              {/* 1. Destination Account(s) & Format Options */}
              <section className="rounded-[24px] bg-white border border-orange-200/80 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.12)] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#141210]">
                      {platformScope === "facebook"
                        ? "1. Facebook Page & Post Format"
                        : platformScope === "instagram"
                        ? "1. Instagram Account & Format"
                        : "1. Select Connected Accounts"}
                    </h2>
                    <p className="text-xs text-stone-500">
                      {platformScope === "facebook"
                        ? "Choose your target Facebook Page and format."
                        : platformScope === "instagram"
                        ? "Choose your target Instagram Professional account and format."
                        : "Select connected Facebook Pages and Instagram accounts to publish together."}
                    </p>
                  </div>

                  {platformScope === "facebook" && (
                    <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/75 p-1 text-[11px] font-medium">
                      {(
                        [
                          { id: "post", label: "Text / Link" },
                          { id: "photo", label: "Photo" },
                          { id: "album", label: "Album" },
                          { id: "video", label: "Video / Reel" },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setFbPostFormat(fmt.id)}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            fbPostFormat === fmt.id
                              ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                              : "text-stone-600 hover:text-[#141210]"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {platformScope === "instagram" && (
                    <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/75 p-1 text-[11px] font-medium">
                      {(
                        [
                          { id: "post", label: "Post" },
                          { id: "carousel", label: "Carousel" },
                          { id: "reel", label: "Reel" },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setIgPostFormat(fmt.id)}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            igPostFormat === fmt.id
                              ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                              : "text-stone-600 hover:text-[#141210]"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {loadingWorkspaceData ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-stone-500">
                    <Loader2 className="w-4 h-4 text-[#EA580C] animate-spin" />
                    <span>Loading connected workspace accounts...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {visibleConnections.map((conn) => {
                      const isSelected = selectedConnectionIds.includes(conn.id);
                      return (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => toggleConnection(conn.id)}
                          className={`text-left rounded-2xl p-3.5 border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                            isSelected
                              ? "bg-[#FFF9F4] border-[#EA580C] shadow-[0_6px_18px_-10px_rgba(234,88,12,0.3)]"
                              : "bg-white border-orange-200/70 hover:border-orange-300"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <PlatformBadgeIcon platform={conn.platform} />
                            <div className="min-w-0">
                              <span className="block text-xs font-semibold text-[#141210] truncate">
                                {conn.accountName}
                              </span>
                              <span className="block text-[11px] text-stone-500 truncate">
                                {conn.username
                                  ? `@${conn.username}`
                                  : conn.platform === "facebook"
                                  ? "Facebook Page"
                                  : "Instagram Pro"}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "bg-[#EA580C] border-[#EA580C] text-white"
                                : "bg-white border-stone-300"
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 2. Platform-Tailored Caption & Post Copy */}
              <section className="rounded-[24px] bg-white border border-orange-200/80 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.12)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#141210]">
                    {platformScope === "facebook"
                      ? "2. Facebook Post Copy"
                      : platformScope === "instagram"
                      ? "2. Instagram Caption & Hashtags"
                      : "2. Caption & Platform Customization"}
                  </h2>

                  {platformScope === "both" ? (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !customizeCaptions;
                        setCustomizeCaptions(next);
                        if (next) {
                          setFbCustomContent((prev) => prev || content);
                          setIgCustomContent((prev) => prev || content);
                        }
                      }}
                      className={`px-3 py-1 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                        customizeCaptions
                          ? "bg-[#EA580C] text-white border-[#EA580C]"
                          : "bg-[#FFFBF7] text-stone-700 border-orange-200 hover:border-[#EA580C]"
                      }`}
                    >
                      {customizeCaptions
                        ? "Custom Captions Active"
                        : "Customize per Platform"}
                    </button>
                  ) : platformScope === "instagram" ? (
                    <span
                      className={`text-[11px] font-mono ${
                        content.length > 2200
                          ? "text-red-600 font-semibold"
                          : "text-stone-400"
                      }`}
                    >
                      {content.length} / 2,200 chars
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono text-stone-400">
                      {content.length} chars
                    </span>
                  )}
                </div>

                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Optional internal draft title (e.g., Q4 Product Launch)"
                  className="w-full rounded-xl bg-[#FFFBF7] border border-orange-200/75 focus:border-[#EA580C] focus:bg-white px-3.5 py-2 text-xs text-[#141210] placeholder:text-stone-400 outline-none transition-all"
                />

                {platformScope === "both" && customizeCaptions ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#141210] flex items-center gap-1.5">
                          <PlatformBadgeIcon platform="facebook" />
                          <span>Facebook Post Copy</span>
                        </span>
                        <span className="text-[11px] font-mono text-stone-400">
                          {fbCustomContent.length} chars
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={fbCustomContent}
                        onChange={(e) => {
                          regenerateIdempotencyKey();
                          setFbCustomContent(e.target.value);
                        }}
                        placeholder="Write copy specifically tailored for your Facebook Page audience..."
                        className="w-full rounded-2xl bg-[#FFFBF7] border border-orange-200/75 focus:border-[#EA580C] focus:bg-white p-3.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all resize-y"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#141210] flex items-center gap-1.5">
                          <PlatformBadgeIcon platform="instagram" />
                          <span>Instagram Caption</span>
                        </span>
                        <span
                          className={`text-[11px] font-mono ${
                            igCustomContent.length > 2200
                              ? "text-red-600 font-semibold"
                              : "text-stone-400"
                          }`}
                        >
                          {igCustomContent.length} / 2,200 chars
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={igCustomContent}
                        onChange={(e) => {
                          regenerateIdempotencyKey();
                          setIgCustomContent(e.target.value);
                        }}
                        placeholder="Write caption & hashtags for your Instagram audience..."
                        className="w-full rounded-2xl bg-[#FFFBF7] border border-orange-200/75 focus:border-[#EA580C] focus:bg-white p-3.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all resize-y"
                      />
                    </div>
                  </div>
                ) : (
                  <textarea
                    rows={5}
                    value={content}
                    onChange={(e) => {
                      regenerateIdempotencyKey();
                      setContent(e.target.value);
                    }}
                    placeholder={
                      platformScope === "facebook"
                        ? "Share an announcement, update, or link with your Facebook Page followers..."
                        : platformScope === "instagram"
                        ? "Write an engaging Instagram caption with hashtags..."
                        : "Write shared post copy for Facebook and Instagram..."
                    }
                    className="w-full rounded-2xl bg-[#FFFBF7] border border-orange-200/75 focus:border-[#EA580C] focus:bg-white p-4 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all resize-y"
                  />
                )}
              </section>

              {/* 3. Platform-Specific Media Assets */}
              <section className="rounded-[24px] bg-white border border-orange-200/80 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.12)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[#141210]">
                      {platformScope === "facebook"
                        ? "3. Media (Optional for Facebook)"
                        : platformScope === "instagram"
                        ? "3. Instagram Media (Required)"
                        : "3. Shared Media Assets"}
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {templateRatio ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF4EA] border border-orange-200 text-[10px] font-semibold text-[#EA580C]">
                            Template Ratio: {templateRatio}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTemplateRatio(null)}
                            className="text-[10px] text-stone-400 hover:text-[#141210] underline cursor-pointer"
                          >
                            Unlock
                          </button>
                        </span>
                      ) : platformScope === "facebook"
                        ? fbPostFormat === "video"
                          ? "Upload 1 MP4/MOV video or Reel for your Facebook Page."
                          : "Optional: attach photos, multi-image album (up to 10), or 1 video."
                        : platformScope === "instagram"
                        ? igPostFormat === "reel"
                          ? "Upload 1 vertical MP4/MOV video for Instagram Reels."
                          : igPostFormat === "carousel"
                          ? "Upload 2 to 10 images/videos and reorder slides below."
                          : "Upload an image (JPG, PNG, WebP up to 8 MB) or video."
                        : "JPG, PNG, WebP (images) or MP4, MOV (video). Up to 10 items for Carousels & Albums."}
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime"
                    onChange={(e) => handleUploadFiles(e.target.files)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => setShowMediaSourceChoice(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFF9F4] border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingMedia ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EA580C]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[#EA580C]" />
                    )}
                    <span>{uploadingMedia ? "Uploading..." : "Upload Media"}</span>
                  </button>
                </div>

                {mediaAssets.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowMediaSourceChoice(true)}
                    className="w-full rounded-2xl border-2 border-dashed border-orange-200/90 hover:border-[#EA580C] bg-[#FFFBF7]/60 py-8 px-4 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-6 h-6 text-[#EA580C]" />
                    <span className="text-xs font-semibold text-[#141210]">
                      Click to select images or videos
                    </span>
                    <span className="text-[11px] text-stone-400">
                      Up to 10 items · Required for Instagram publishing
                    </span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {mediaAssets.map((asset, idx) => (
                      <div
                        key={asset.id}
                        className="group relative rounded-2xl border border-orange-200/80 bg-[#FFFBF7] overflow-hidden"
                      >
                        <div
                          style={
                            templateCssAspectRatio
                              ? { aspectRatio: templateCssAspectRatio }
                              : undefined
                          }
                          className={`w-full bg-[#FFF4EA] relative overflow-hidden flex items-center justify-center ${
                            templateCssAspectRatio ? "" : "min-h-[120px] max-h-56"
                          }`}
                        >
                          {asset.mediaType === "video" ? (
                            <video
                              src={asset.previewUrl}
                              controls
                              className={
                                templateCssAspectRatio
                                  ? "w-full h-full object-cover"
                                  : "w-full max-h-56 object-contain"
                              }
                            />
                          ) : (
                            <img
                              src={asset.previewUrl}
                              alt={asset.originalName}
                              className={
                                templateCssAspectRatio
                                  ? "w-full h-full object-cover"
                                  : "w-full max-h-56 object-contain"
                              }
                            />
                          )}
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#141210]/75 text-white text-[10px] font-mono">
                            #{idx + 1}
                          </span>
                          <div className="absolute top-2 right-2 flex items-center gap-1">
                            {asset.mediaType === "image" &&
                              asset.mimeType !== "image/gif" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCropTarget({
                                      imageUrl: asset.previewUrl,
                                      fileName: asset.originalName,
                                      replaceAssetId: asset.id,
                                    })
                                  }
                                  title={`Crop ${asset.originalName}`}
                                  aria-label={`Crop ${asset.originalName}`}
                                  className="w-6 h-6 rounded-full bg-white/95 text-stone-700 hover:text-[#EA580C] shadow-sm flex items-center justify-center cursor-pointer"
                                >
                                  <Crop className="w-3 h-3" />
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => removeMedia(asset.id)}
                              aria-label={`Remove ${asset.originalName}`}
                              className="w-6 h-6 rounded-full bg-white/95 text-stone-700 hover:text-red-600 shadow-sm flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-2 flex items-center justify-between gap-1 bg-white border-t border-orange-100">
                          <span className="text-[10px] text-stone-500 truncate flex items-center gap-1">
                            {asset.mediaType === "video" && (
                              <Film className="w-3 h-3 text-[#EA580C] shrink-0" />
                            )}
                            {asset.originalName}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveMedia(idx, -1)}
                              aria-label="Move left"
                              className="p-1 rounded-md border border-orange-100 text-stone-600 hover:text-[#EA580C] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === mediaAssets.length - 1}
                              onClick={() => moveMedia(idx, 1)}
                              aria-label="Move right"
                              className="p-1 rounded-md border border-orange-100 text-stone-600 hover:text-[#EA580C] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Validation & Publish Bar */}
              <section className="rounded-[24px] bg-white border border-orange-200/80 p-5 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
                {validationIssues.length > 0 && (
                  <ul className="space-y-1.5 rounded-xl bg-[#FFF9F4] border border-orange-200/80 p-3.5 text-xs text-stone-700">
                    {validationIssues.map((issue) => (
                      <li key={issue} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C] mt-1.5 shrink-0" />
                        <span>{issue}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {showSchedulePanel && (
                  <div className="rounded-2xl bg-[#FFF9F4] border border-orange-200/85 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#141210]">
                        <Calendar className="w-4 h-4 text-[#EA580C]" />
                        <span>
                          {editingScheduleId
                            ? "Reschedule & Update Post"
                            : "Schedule Future Publish"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSchedulePanel(false);
                          setEditingScheduleId(null);
                        }}
                        className="text-xs text-stone-500 hover:text-[#141210] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="schedule-date"
                          className="block text-[11px] font-semibold text-[#141210] mb-1"
                        >
                          Date
                        </label>
                        <input
                          id="schedule-date"
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          className="w-full rounded-xl bg-white border border-orange-200 focus:border-[#EA580C] px-3 py-2 text-xs text-[#141210] outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="schedule-time"
                          className="block text-[11px] font-semibold text-[#141210] mb-1"
                        >
                          Time
                        </label>
                        <input
                          id="schedule-time"
                          type="time"
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          className="w-full rounded-xl bg-white border border-orange-200 focus:border-[#EA580C] px-3 py-2 text-xs text-[#141210] outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="schedule-tz"
                          className="block text-[11px] font-semibold text-[#141210] mb-1"
                        >
                          Time Zone
                        </label>
                        <div className="relative">
                          <Globe className="w-3.5 h-3.5 text-[#EA580C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <select
                            id="schedule-tz"
                            value={scheduleTimezone}
                            onChange={(e) => setScheduleTimezone(e.target.value)}
                            className="w-full rounded-xl bg-white border border-orange-200 focus:border-[#EA580C] pl-8 pr-3 py-2 text-xs text-[#141210] outline-none"
                          >
                            {timezoneOptions.map((tz) => (
                              <option key={tz} value={tz}>
                                {tz}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <BestTimeSuggestions
                      timezone={scheduleTimezone}
                      onApply={(localDate, localTime) => {
                        setScheduleDate(localDate);
                        setScheduleTime(localTime);
                      }}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-stone-500">
                        Automatically published via Ad Studio X background scheduler.
                      </span>
                      <button
                        type="button"
                        disabled={scheduling || validationIssues.length > 0}
                        onClick={handleSchedulePost}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold shadow-sm disabled:opacity-50 cursor-pointer"
                      >
                        {scheduling && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {editingScheduleId
                            ? "Update Schedule"
                            : "Confirm & Schedule"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={savingDraft}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-orange-200 hover:border-[#EA580C] text-xs font-semibold text-[#141210] hover:text-[#EA580C] disabled:opacity-50 cursor-pointer"
                  >
                    {savingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5 text-[#EA580C]" />
                    )}
                    <span>
                      {editingDraftId ? "Update Draft" : "Save Draft"}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowSchedulePanel((v) => !v)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        showSchedulePanel
                          ? "bg-[#FFF9F4] border-[#EA580C] text-[#EA580C]"
                          : "bg-white border-orange-200 hover:border-[#EA580C] text-[#141210] hover:text-[#EA580C]"
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>
                        {editingScheduleId ? "Reschedule" : "Schedule Post"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={publishing || validationIssues.length > 0}
                      onClick={handlePublishNow}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] hover:from-[#C2410C] hover:to-[#EA580C] text-white text-xs font-semibold shadow-[0_10px_24px_-6px_rgba(234,88,12,0.5)] disabled:opacity-50 cursor-pointer"
                    >
                      {publishing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Publishing to Meta...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Publish Now</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </section>

              {/* Immediate Per-Account Publishing Results */}
              {latestBatch && (
                <section className="rounded-[24px] bg-white border border-orange-300/80 p-5 sm:p-6 shadow-[0_12px_32px_-16px_rgba(234,88,12,0.18)] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#141210]">
                      Publishing Results
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                        latestBatch.status === "succeeded"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : latestBatch.status === "partial"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-red-50 text-red-700 border-red-200"
                      }`}
                    >
                      {latestBatch.status}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {latestBatch.records.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <PlatformBadgeIcon platform={rec.platform} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#141210]">
                              {rec.accountName}
                            </div>
                            {rec.status === "published" ? (
                              <div className="text-[11px] text-emerald-700 mt-0.5">
                                Published · Post ID: {rec.metaPostId}
                              </div>
                            ) : (
                              <div className="text-[11px] text-red-600 mt-0.5">
                                {rec.errorMessage || "Failed to publish."}
                              </div>
                            )}
                          </div>
                        </div>

                        {rec.postUrl && (
                          <a
                            href={rec.postUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline shrink-0"
                          >
                            <span>View Post</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* RIGHT: Platform-Tailored Live Previews */}
            <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4">
              <div className="rounded-[24px] bg-white border border-orange-200/80 p-5 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.14)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#141210]">
                    {platformScope === "facebook"
                      ? "Facebook Page Preview"
                      : platformScope === "instagram"
                      ? "Instagram Post Preview"
                      : "Multi-Platform Preview"}
                  </h2>
                  {platformScope === "both" ? (
                    <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/75 p-1 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => setPreviewTab("facebook")}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${
                          previewTab === "facebook"
                            ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                            : "text-stone-600"
                        }`}
                      >
                        Facebook
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab("instagram")}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${
                          previewTab === "instagram"
                            ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                            : "text-stone-600"
                        }`}
                      >
                        Instagram
                      </button>
                    </div>
                  ) : (
                    <PlatformBadgeIcon platform={platformScope} />
                  )}
                </div>

                {/* Facebook Feed Preview */}
                {previewTab === "facebook" && (
                  <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-xs">
                    <div className="p-3.5 flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-full bg-[#1877F2] text-white font-bold text-sm flex items-center justify-center shrink-0">
                        {fbPreviewAccount?.accountName.charAt(0).toUpperCase() ||
                          "F"}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141210] truncate">
                          {fbPreviewAccount?.accountName || "Your Facebook Page"}
                        </div>
                        <div className="text-[10px] text-stone-400">
                          Just now · Public
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3 text-xs text-[#141210] whitespace-pre-wrap break-words min-h-[38px]">
                      {effectiveFbCaption.trim() || (
                        <span className="text-stone-400">
                          Your Facebook post copy will appear here...
                        </span>
                      )}
                    </div>

                    {mediaAssets.length > 0 && (
                      <div
                        className={`grid gap-0.5 bg-stone-100 ${
                          mediaAssets.length === 1
                            ? "grid-cols-1"
                            : "grid-cols-2"
                        }`}
                      >
                        {mediaAssets.slice(0, 4).map((m, idx) => (
                          <div
                            key={m.id}
                            style={
                              mediaAssets.length === 1 && templateCssAspectRatio
                                ? { aspectRatio: templateCssAspectRatio }
                                : undefined
                            }
                            className={`relative bg-[#FFF4EA] overflow-hidden flex items-center justify-center ${
                              mediaAssets.length === 1
                                ? templateCssAspectRatio
                                  ? "w-full"
                                  : "w-full max-h-[420px]"
                                : "aspect-square"
                            }`}
                          >
                            {m.mediaType === "video" ? (
                              <video
                                src={m.previewUrl}
                                controls={mediaAssets.length === 1}
                                className={
                                  mediaAssets.length === 1
                                    ? templateCssAspectRatio
                                      ? "w-full h-full object-cover"
                                      : "w-full max-h-[420px] object-contain"
                                    : "w-full h-full object-cover"
                                }
                              />
                            ) : (
                              <img
                                src={m.previewUrl}
                                alt={m.originalName}
                                className={
                                  mediaAssets.length === 1
                                    ? templateCssAspectRatio
                                      ? "w-full h-full object-cover"
                                      : "w-full max-h-[420px] object-contain"
                                    : "w-full h-full object-cover"
                                }
                              />
                            )}
                            {idx === 3 && mediaAssets.length > 4 && (
                              <div className="absolute inset-0 bg-black/55 text-white text-sm font-bold flex items-center justify-center">
                                +{mediaAssets.length - 4}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="px-4 py-2.5 border-t border-stone-100 flex items-center justify-between text-[11px] font-medium text-stone-500">
                      <span>Like</span>
                      <span>Comment</span>
                      <span>Share</span>
                    </div>
                  </div>
                )}

                {/* Instagram Feed / Carousel Preview */}
                {previewTab === "instagram" && (
                  <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-xs">
                    <div className="p-3 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FD5949] via-[#D6249F] to-[#285AEB] p-[1.5px] shrink-0">
                          <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-[11px] font-bold text-[#141210]">
                            {igPreviewAccount?.accountName
                              .charAt(0)
                              .toUpperCase() || "I"}
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-[#141210] truncate">
                          {igPreviewAccount?.username ||
                            igPreviewAccount?.accountName ||
                            "instagram_account"}
                        </span>
                      </div>
                      {mediaAssets.length > 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#141210]/75 text-white text-[10px] font-mono">
                          {safeCarouselIdx + 1}/{mediaAssets.length}
                        </span>
                      )}
                    </div>

                    <div
                      style={
                        templateCssAspectRatio
                          ? { aspectRatio: templateCssAspectRatio }
                          : undefined
                      }
                      className={`relative bg-[#FFF4EA] flex items-center justify-center overflow-hidden ${
                        templateCssAspectRatio
                          ? "w-full"
                          : mediaAssets.length === 0
                          ? "aspect-square"
                          : "w-full max-h-[420px]"
                      }`}
                    >
                      {mediaAssets.length === 0 ? (
                        <div className="p-6 text-center text-xs text-stone-400">
                          Upload an image or video to preview Instagram Feed /
                          Carousel
                        </div>
                      ) : mediaAssets[safeCarouselIdx]?.mediaType === "video" ? (
                        <video
                          src={mediaAssets[safeCarouselIdx].previewUrl}
                          controls
                          className={
                            templateCssAspectRatio
                              ? "w-full h-full object-cover"
                              : "w-full max-h-[420px] object-contain"
                          }
                        />
                      ) : (
                        <img
                          src={mediaAssets[safeCarouselIdx]?.previewUrl}
                          alt="Instagram preview"
                          className={
                            templateCssAspectRatio
                              ? "w-full h-full object-cover"
                              : "w-full max-h-[420px] object-contain"
                          }
                        />
                      )}

                      {mediaAssets.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setIgCarouselIdx((i) => Math.max(0, i - 1))
                            }
                            disabled={safeCarouselIdx === 0}
                            className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-[#141210] flex items-center justify-center shadow-sm disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setIgCarouselIdx((i) =>
                                Math.min(mediaAssets.length - 1, i + 1)
                              )
                            }
                            disabled={safeCarouselIdx === mediaAssets.length - 1}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 text-[#141210] flex items-center justify-center shadow-sm disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    <div className="p-3.5 text-xs text-[#141210] whitespace-pre-wrap break-words">
                      <span className="font-semibold mr-1.5">
                        {igPreviewAccount?.username ||
                          igPreviewAccount?.accountName ||
                          "instagram_account"}
                      </span>
                      <span className="text-stone-700">
                        {effectiveIgCaption.trim() || "Your Instagram caption..."}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          )}

          {/* Bottom Section: Publishing History & Saved Drafts */}
          <section className="rounded-[24px] bg-white border border-orange-200/80 p-5 sm:p-6 shadow-[0_8px_28px_-16px_rgba(234,88,12,0.12)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 pb-4">
              <div className="inline-flex rounded-xl bg-[#FFFBF7] border border-orange-200/75 p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("history")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer ${
                    activeBottomTab === "history"
                      ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                      : "text-stone-600"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Publishing History ({filteredHistory.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("scheduled")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer ${
                    activeBottomTab === "scheduled"
                      ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                      : "text-stone-600"
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Scheduled Posts ({filteredScheduled.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBottomTab("drafts")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg cursor-pointer ${
                    activeBottomTab === "drafts"
                      ? "bg-white text-[#EA580C] font-semibold shadow-xs border border-orange-200/80"
                      : "text-stone-600"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Saved Drafts ({filteredDrafts.length})</span>
                </button>
              </div>
            </div>

            {activeBottomTab === "history" ? (
              filteredHistory.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500">
                  No publishing history for this workspace yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHistory.map((batch) => (
                    <div
                      key={batch.id}
                      className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                          <span>
                            {new Date(batch.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                            batch.status === "succeeded"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : batch.status === "partial"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {batch.status}
                        </span>
                      </div>

                      {batch.content && (
                        <p className="text-xs text-[#141210] line-clamp-2">
                          {batch.content}
                        </p>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {batch.records.map((rec) => (
                          <div
                            key={rec.id}
                            className="rounded-xl bg-white border border-orange-100 p-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlatformBadgeIcon platform={rec.platform} />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#141210] truncate">
                                  {rec.accountName}
                                </div>
                                <div className="text-[11px] truncate">
                                  {rec.status === "published" ? (
                                    <span className="text-emerald-700">
                                      ID: {rec.metaPostId}
                                    </span>
                                  ) : (
                                    <span className="text-red-600">
                                      {rec.errorMessage || "Failed"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {rec.postUrl && (
                              <a
                                href={rec.postUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-semibold text-[#EA580C] hover:underline shrink-0 inline-flex items-center gap-1"
                              >
                                <span>Open</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : activeBottomTab === "scheduled" ? (
              filteredScheduled.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500">
                  No scheduled posts in this workspace yet. Use{" "}
                  <strong className="text-[#EA580C]">Schedule Post</strong>{" "}
                  above to queue content for future automatic publishing.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredScheduled.map((sched) => {
                    const isBusy = scheduleBusyId === sched.id;
                    const connMap = new Map(connections.map((c) => [c.id, c]));
                    return (
                      <div
                        key={sched.id}
                        className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#141210]">
                              <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                              <span>
                                {sched.localDate} at {sched.localTime} (
                                {sched.timezone})
                              </span>
                            </span>
                            <span className="text-[11px] text-stone-400">
                              {sched.mediaAssets.length} media ·{" "}
                              {sched.selectedConnectionIds.length} account(s)
                            </span>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${getScheduleStatusPillClass(
                              sched.status
                            )}`}
                          >
                            {sched.status === "publishing" && (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            )}
                            <span>{sched.status}</span>
                          </span>
                        </div>

                        <p className="text-xs text-[#141210] line-clamp-2">
                          {sched.content || "(No text content)"}
                        </p>

                        {/* Target account badges */}
                        <div className="flex flex-wrap items-center gap-2">
                          {sched.selectedConnectionIds.map((cid) => {
                            const acc = connMap.get(cid);
                            if (!acc) return null;
                            return (
                              <span
                                key={cid}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-orange-100 text-[11px] font-medium text-[#141210]"
                              >
                                <PlatformBadgeIcon platform={acc.platform} />
                                <span>
                                  {acc.username
                                    ? `@${acc.username}`
                                    : acc.accountName}
                                </span>
                              </span>
                            );
                          })}
                        </div>

                        {/* Error banner if failed or partial */}
                        {sched.lastError && (
                          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700 flex items-start gap-2">
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                            <span>{sched.lastError}</span>
                          </div>
                        )}

                        {/* Execution results once attempted */}
                        {sched.records.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {sched.records.map((rec) => (
                              <div
                                key={rec.id}
                                className="rounded-xl bg-white border border-orange-100 px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="truncate font-medium text-[#141210]">
                                  {rec.accountName} ·{" "}
                                  <span
                                    className={
                                      rec.status === "published"
                                        ? "text-emerald-700"
                                        : "text-red-600"
                                    }
                                  >
                                    {rec.status}
                                  </span>
                                </span>
                                {rec.postUrl && (
                                  <a
                                    href={rec.postUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-[#EA580C] hover:underline shrink-0 inline-flex items-center gap-1"
                                  >
                                    <span>View</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Scheduled Post Action Controls */}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-orange-100 text-xs">
                          {(sched.status === "failed" ||
                            sched.status === "partial") && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRetryScheduled(sched.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>
                                {sched.status === "partial"
                                  ? "Retry Failed"
                                  : "Retry Publish"}
                              </span>
                            </button>
                          )}

                          {sched.status !== "publishing" &&
                            sched.status !== "published" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleLoadScheduledForEdit(sched)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 hover:border-[#EA580C] text-[11px] font-semibold text-[#141210] hover:text-[#EA580C] cursor-pointer disabled:opacity-50"
                              >
                                Edit / Reschedule
                              </button>
                            )}

                          {sched.status === "scheduled" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCancelScheduled(sched.id)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 hover:border-red-300 text-[11px] font-medium text-red-600 cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}

                          {sched.status !== "publishing" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteScheduled(sched.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-[11px] font-medium text-stone-600 hover:border-red-300 hover:text-red-600 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : filteredDrafts.length === 0 ? (
              <div className="py-8 text-center text-xs text-stone-500">
                No saved drafts in this workspace yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredDrafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-semibold text-[#141210] truncate">
                          {draft.title}
                        </span>
                        <span className="text-[10px] text-stone-400 shrink-0">
                          {new Date(draft.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 line-clamp-2">
                        {draft.content || "(No text content)"}
                      </p>
                      <div className="text-[11px] text-stone-400 mt-2">
                        {draft.mediaAssets.length} media item(s) ·{" "}
                        {draft.selectedConnectionIds.length} account(s)
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-orange-100">
                      <button
                        type="button"
                        onClick={() => handleLoadDraft(draft)}
                        className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
                      >
                        Reopen &amp; Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(draft.id)}
                        aria-label={`Delete draft ${draft.title}`}
                        className="text-xs text-stone-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      <CropImageModal
        file={cropTarget?.file ?? null}
        imageUrl={cropTarget?.imageUrl ?? null}
        fileName={cropTarget?.fileName}
        allowSkip={Boolean(cropTarget?.file)}
        lockedRatio={templateRatio}
        defaultRatioId={
          platformScope === "instagram"
            ? igPostFormat === "reel"
              ? "9:16"
              : igPostFormat === "carousel"
              ? "1:1"
              : "4:5"
            : "original"
        }
        onCancel={() => setCropTarget(null)}
        onSkip={() => {
          const original = cropTarget?.file;
          setCropTarget(null);
          if (original) {
            void uploadMediaFiles([original]);
          }
        }}
        onConfirm={(croppedFile) => {
          const replaceId = cropTarget?.replaceAssetId;
          setCropTarget(null);
          void uploadMediaFiles([croppedFile], replaceId);
        }}
      />

      <MediaSourceChoiceModal
        open={showMediaSourceChoice}
        onClose={() => setShowMediaSourceChoice(false)}
        onChooseUpload={() => {
          setShowMediaSourceChoice(false);
          fileInputRef.current?.click();
        }}
        onChooseAssets={() => {
          setShowMediaSourceChoice(false);
          void openAssetsPicker();
        }}
      />

      <SaveToAssetsPromptModal
        items={pendingAssetsPrompt}
        saving={savingToAssets}
        onSaveToAssets={() => void handleSaveUploadedToAssets()}
        onPostOnly={handleKeepForPostOnly}
      />

      {showAssetsPicker && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-3xl max-h-[82vh] rounded-[24px] bg-white border border-orange-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-orange-100">
              <div>
                <h3 className="text-base font-semibold text-[#141210]">
                  Pick from Assets Library
                </h3>
                <p className="text-xs text-stone-500">
                  Select any image, video, or GIF uploaded in Creative Studio → Assets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssetsPicker(false)}
                aria-label="Close assets picker"
                className="p-2 rounded-xl border border-orange-200 text-stone-500 hover:text-[#141210] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              {loadingLibraryAssets ? (
                <div className="flex items-center gap-2 py-8 text-sm text-stone-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                  Loading Assets Library...
                </div>
              ) : libraryAssets.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFBF7] border border-orange-100 p-8 text-center text-xs text-stone-500">
                  No assets found yet. Upload media in Creative Studio → Assets or use Upload Media.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {libraryAssets.map((item) => {
                    const alreadyAdded = mediaAssets.some((m) => m.id === item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => attachFromAssetsLibrary(item)}
                        className={`group text-left rounded-2xl border overflow-hidden transition-all cursor-pointer ${
                          alreadyAdded
                            ? "border-[#EA580C] bg-[#FFF4EA]"
                            : "border-orange-100 bg-[#FFFBF7] hover:border-[#EA580C]"
                        }`}
                      >
                        <div className="h-36 bg-[#FFF4EA] flex items-center justify-center overflow-hidden">
                          {item.kind === "video" ? (
                            <video
                              src={item.previewUrl}
                              muted
                              preload="metadata"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <img
                              src={item.previewUrl}
                              alt={item.originalName}
                              className="w-full h-full object-contain"
                            />
                          )}
                        </div>
                        <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#141210] truncate">
                            {item.originalName}
                          </span>
                          <span className="text-[10px] uppercase font-semibold text-[#EA580C] shrink-0">
                            {alreadyAdded ? "Added" : item.kind}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
