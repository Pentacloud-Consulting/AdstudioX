import type React from "react";
import {
  AlertTriangle,
  ClipboardCheck,
  Heart,
  Mail,
  MessageCircle,
  Send,
} from "lucide-react";
import type {
  ChannelHealth,
  NotificationChannelStatus,
  NotificationItem,
  NotificationKind,
  NotificationPlatform,
} from "@/Backend/Notifications/types";

export const FEED_POLL_MS = 60 * 1000;
export const SYNC_POLL_MS = 5 * 60 * 1000;

export const PLATFORM_META: Record<
  NotificationPlatform,
  { label: string; color: string }
> = {
  facebook: { label: "Facebook", color: "#1877F2" },
  instagram: { label: "Instagram", color: "#E1306C" },
  linkedin: { label: "LinkedIn", color: "#0A66C2" },
  workspace: { label: "Workspace", color: "#EA580C" },
};

export const KIND_ICON: Record<
  NotificationKind,
  React.ComponentType<{ className?: string }>
> = {
  post_published: Send,
  post_failed: AlertTriangle,
  comment: MessageCircle,
  message: Mail,
  reaction: Heart,
  approval: ClipboardCheck,
};

export const HEALTH_META: Record<ChannelHealth, { label: string; dot: string }> = {
  connected: { label: "Connected", dot: "bg-emerald-500" },
  needs_reconnect: { label: "Reconnect", dot: "bg-red-500" },
  not_connected: { label: "Not connected", dot: "bg-stone-300" },
  unknown: { label: "Unknown", dot: "bg-stone-300" },
};

export type NotificationFilterId =
  | "all"
  | "unread"
  | "posts"
  | "comments"
  | "likes"
  | "messages";

export const NOTIFICATION_FILTERS: Array<{
  id: NotificationFilterId;
  label: string;
  match: (item: NotificationItem) => boolean;
}> = [
  { id: "all", label: "All", match: () => true },
  { id: "unread", label: "Unread", match: (i) => !i.read },
  {
    id: "posts",
    label: "Posts",
    match: (i) =>
      i.kind === "post_published" ||
      i.kind === "post_failed" ||
      i.kind === "approval",
  },
  { id: "comments", label: "Comments", match: (i) => i.kind === "comment" },
  { id: "likes", label: "Likes", match: (i) => i.kind === "reaction" },
  { id: "messages", label: "Messages", match: (i) => i.kind === "message" },
];

export function timeAgo(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

export function channelTitle(c: NotificationChannelStatus, now: number): string {
  const parts = [`${PLATFORM_META[c.platform].label}: ${HEALTH_META[c.health].label}`];
  if (c.health !== "not_connected") {
    parts.push(
      c.lastCheckedAt
        ? `Last checked ${timeAgo(c.lastCheckedAt, now).toLowerCase()}`
        : "Not checked yet"
    );
  }
  return parts.join(". ");
}

export async function postNotificationAction(
  body: Record<string, unknown>
): Promise<boolean> {
  try {
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

