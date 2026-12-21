import { Collection, ObjectId } from "mongodb";
import { getDb } from "@/Backend/DB/mongodb";

export type WorkspaceRole = "owner" | "admin" | "editor";
export type SocialPlatform = "facebook" | "instagram";
export type OAuthScopeTarget = "meta" | SocialPlatform;
export type MetaAuthMethod =
  | "facebook_login"
  | "instagram_login"
  | "unified_login";
export type ConnectionStatus =
  | "connected"
  | "expired"
  | "revoked"
  | "disconnected";

export interface UserDoc {
  _id?: ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  status: "active" | "disabled";
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceDoc {
  _id?: ObjectId;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  userId: ObjectId;
  role: WorkspaceRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface MetaAppConfigDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  configuredByUserId: ObjectId;
  appId: string;
  encryptedAppSecret: string;
  fbLoginConfigId?: string | null;
  igLoginFlow: "facebook_login" | "instagram_login" | "unified_login";
  igAppId?: string | null;
  encryptedIgAppSecret?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MetaConnectionDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectedByUserId: ObjectId;
  metaUserId: string;
  metaUserName: string;
  metaPictureUrl?: string;
  encryptedUserToken: string;
  encryptedAdsToken?: string | null;
  tokenExpiresAt?: Date | null;
  grantedScopes: string[];
  adsGrantedScopes?: string[];
  status: ConnectionStatus;
  lastError?: string | null;
  lastVerifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OAuthStateDoc {
  _id?: ObjectId;
  stateHash: string;
  userId: ObjectId;
  workspaceId: ObjectId;
  platform: OAuthScopeTarget;
  authMethod: MetaAuthMethod;
  redirectUri: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface OAuthCandidateAccount {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  tasks?: string[];
  encryptedUserToken: string;
  encryptedAccountToken: string;
  tokenExpiresAt?: Date | null;
  grantedScopes: string[];
}

export interface OAuthPendingSelectionDoc {
  _id?: ObjectId;
  selectionTokenHash: string;
  workspaceId: ObjectId;
  userId: ObjectId;
  platform: SocialPlatform;
  authMethod: MetaAuthMethod;
  candidates: OAuthCandidateAccount[];
  expiresAt: Date;
  createdAt: Date;
}

export interface SocialConnectionDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectedByUserId: ObjectId;
  platform: SocialPlatform;
  authMethod: MetaAuthMethod;
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  encryptedUserToken: string;
  encryptedAccessToken: string;
  tokenExpiresAt?: Date | null;
  grantedScopes: string[];
  status: ConnectionStatus;
  lastError?: string | null;
  lastVerifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaAssetDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  uploadedByUserId: ObjectId;
  storageKey: string;
  gridfsFileId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: "image" | "video";
  width?: number;
  height?: number;
  aspectRatio?: number;
  inAssetsLibrary?: boolean;
  createdAt: Date;
}

export interface PostDraftMediaItem {
  assetId: string;
  order: number;
}

export interface PostDraftDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  createdByUserId: ObjectId;
  title: string;
  content: string;
  targetPlatforms: SocialPlatform[];
  selectedConnectionIds: string[];
  mediaItems: PostDraftMediaItem[];
  createdAt: Date;
  updatedAt: Date;
}

export type PublishBatchStatus =
  | "processing"
  | "succeeded"
  | "partial"
  | "failed";

export interface PublishBatchDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  userId: ObjectId;
  idempotencyKey: string;
  draftId?: string | null;
  content: string;
  mediaAssetIds: string[];
  status: PublishBatchStatus;
  createdAt: Date;
  completedAt?: Date | null;
}

export type PublishRecordStatus =
  | "pending"
  | "processing"
  | "published"
  | "failed";

export interface PublishRecordDoc {
  _id?: ObjectId;
  batchId: ObjectId;
  workspaceId: ObjectId;
  userId: ObjectId;
  connectionId: ObjectId;
  platform: SocialPlatform;
  externalAccountId: string;
  accountName: string;
  content: string;
  mediaRefs: string[];
  metaPostId?: string | null;
  metaContainerId?: string | null;
  postUrl?: string | null;
  status: PublishRecordStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
  createdAt: Date;
  publishedAt?: Date | null;
}

export type ScheduledPostStatus =
  | "scheduled"
  | "publishing"
  | "published"
  | "partial"
  | "failed"
  | "cancelled";

export interface ScheduledPostDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  userId: ObjectId;
  title: string;
  content: string;
  selectedConnectionIds: string[];
  mediaItems: PostDraftMediaItem[];
  scheduledForUtc: Date;
  timezone: string;
  localDate: string;
  localTime: string;
  status: ScheduledPostStatus;
  publishBatchId?: ObjectId | null;
  lastError?: string | null;
  attemptCount: number;
  requestOrigin?: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt?: Date | null;
}

export type InboxChannelType = "comment" | "dm";
export type InboxMessageStatus =
  | "received"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export interface InboxPostPreview {
  caption?: string;
  mediaUrl?: string;
  permalink?: string;
  mediaType?: string;
}

export interface InboxMessageAttachment {
  type: string;
  url?: string;
  name?: string;
}

export interface InboxThreadDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectionId: ObjectId;
  platform: SocialPlatform;
  channelType: InboxChannelType;
  externalThreadId: string;
  externalPostId?: string;
  postPreview?: InboxPostPreview;
  participantId: string;
  participantName: string;
  participantUsername?: string;
  participantAvatarUrl?: string;
  lastMessageText: string;
  lastMessageAt: Date;
  unreadCount: number;
  isRead: boolean;
  status?: "open" | "pending" | "resolved";
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  tags?: string[];
  messagingWindowExpiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InboxMessageDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectionId: ObjectId;
  threadId: ObjectId;
  platform: SocialPlatform;
  channelType: InboxChannelType;
  externalMessageId: string;
  parentExternalId?: string | null;
  senderId: string;
  senderName: string;
  senderUsername?: string;
  senderAvatarUrl?: string;
  isIncoming: boolean;
  text: string;
  attachments?: InboxMessageAttachment[];
  status: InboxMessageStatus;
  sentAt: Date;
  createdAt: Date;
}

export async function getCollections(): Promise<{
  users: Collection<UserDoc>;
  workspaces: Collection<WorkspaceDoc>;
  workspaceMembers: Collection<WorkspaceMemberDoc>;
  metaAppConfigs: Collection<MetaAppConfigDoc>;
  metaConnections: Collection<MetaConnectionDoc>;
  oauthStates: Collection<OAuthStateDoc>;
  oauthPendingSelections: Collection<OAuthPendingSelectionDoc>;
  socialConnections: Collection<SocialConnectionDoc>;
  mediaAssets: Collection<MediaAssetDoc>;
  postDrafts: Collection<PostDraftDoc>;
  publishBatches: Collection<PublishBatchDoc>;
  publishRecords: Collection<PublishRecordDoc>;
  scheduledPosts: Collection<ScheduledPostDoc>;
  inboxThreads: Collection<InboxThreadDoc>;
  inboxMessages: Collection<InboxMessageDoc>;
}> {
  const db = await getDb();
  return {
    users: db.collection<UserDoc>("users"),
    workspaces: db.collection<WorkspaceDoc>("workspaces"),
    workspaceMembers: db.collection<WorkspaceMemberDoc>("workspace_members"),
    metaAppConfigs: db.collection<MetaAppConfigDoc>("meta_app_configs"),
    metaConnections: db.collection<MetaConnectionDoc>("meta_connections"),
    oauthStates: db.collection<OAuthStateDoc>("oauth_states"),
    oauthPendingSelections: db.collection<OAuthPendingSelectionDoc>(
      "oauth_pending_selections"
    ),
    socialConnections: db.collection<SocialConnectionDoc>("social_connections"),
    mediaAssets: db.collection<MediaAssetDoc>("media_assets"),
    postDrafts: db.collection<PostDraftDoc>("post_drafts"),
    publishBatches: db.collection<PublishBatchDoc>("publish_batches"),
    publishRecords: db.collection<PublishRecordDoc>("publish_records"),
    scheduledPosts: db.collection<ScheduledPostDoc>("scheduled_posts"),
    inboxThreads: db.collection<InboxThreadDoc>("inbox_threads"),
    inboxMessages: db.collection<InboxMessageDoc>("inbox_messages"),
  };
}

