export type NotificationPlatform =
  | "facebook"
  | "instagram"
  | "linkedin"
  | "workspace";

export type NotificationKind =
  | "post_published"
  | "post_failed"
  | "comment"
  | "message"
  | "reaction"
  | "approval";

export interface NotificationItem {
  id: string;
  platform: NotificationPlatform;
  kind: NotificationKind;
  title: string;
  detail: string;
  /** Page or account the activity belongs to. */
  accountName: string;
  /** Where the bell sends the user on click (always inside the app). */
  href: string;
  /** When it happened on the platform (ISO). */
  occurredAt: string;
  read: boolean;
}

export type ChannelHealth =
  | "connected"
  | "needs_reconnect"
  | "not_connected"
  | "unknown";

export interface NotificationChannelStatus {
  platform: "facebook" | "instagram" | "linkedin";
  health: ChannelHealth;
  lastCheckedAt: string | null;
  /** Plain-language problem from the last check, if there was one. */
  notice: string | null;
}

export interface NotificationFeed {
  items: NotificationItem[];
  unreadCount: number;
  channels: NotificationChannelStatus[];
  /** Sources that could not be read this time; the rest of the feed is still valid. */
  warnings: string[];
}
