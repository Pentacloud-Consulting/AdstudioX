import crypto from "crypto";
import { ObjectId } from "mongodb";
import {
  getCollections,
  InboxChannelType,
  InboxMessageAttachment,
  InboxMessageDoc,
  InboxPostPreview,
  InboxThreadDoc,
  SocialConnectionDoc,
  SocialPlatform,
} from "@/Backend/DB/models";
import { buildSignedMetaMediaUrl, getWorkspaceMediaAssets } from "@/Backend/Media/storage";
import { MetaApiError, metaGraphFetch, MetaHost } from "@/Backend/Meta/graphClient";
import { processIncomingCommentAutomation } from "@/Backend/Meta/automation";
import { decryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";

export type InboxFilterBucket =
  | "all"
  | "ig_comments"
  | "fb_comments"
  | "ig_dms"
  | "fb_messages";

export interface SerializedInboxMessage {
  id: string;
  threadId: string;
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
  attachments: InboxMessageAttachment[];
  status: InboxMessageDoc["status"];
  sentAt: string;
}

export interface SerializedInboxThread {
  id: string;
  connectionId: string;
  accountName: string;
  accountUsername?: string;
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
  lastMessageAt: string;
  unreadCount: number;
  isRead: boolean;
  status: "open" | "pending" | "resolved";
  assignedToUserId: string | null;
  assignedToName: string | null;
  tags: string[];
  messagingWindowExpiresAt?: string | null;
  canReplyWithinWindow: boolean;
}

export interface InboxListCounts {
  all: number;
  igComments: number;
  fbComments: number;
  igDms: number;
  fbMessages: number;
  totalUnread: number;
}

function serializeThread(
  doc: InboxThreadDoc,
  connMap: Map<string, SocialConnectionDoc>
): SerializedInboxThread {
  const conn = connMap.get(doc.connectionId.toHexString());
  const windowExp = doc.messagingWindowExpiresAt
    ? doc.messagingWindowExpiresAt.toISOString()
    : null;
  const canReplyWithinWindow =
    doc.channelType === "comment" ||
    !doc.messagingWindowExpiresAt ||
    doc.messagingWindowExpiresAt.getTime() > Date.now();

  return {
    id: doc._id!.toHexString(),
    connectionId: doc.connectionId.toHexString(),
    accountName: conn?.accountName || "Meta Account",
    accountUsername: conn?.username,
    platform: doc.platform,
    channelType: doc.channelType,
    externalThreadId: doc.externalThreadId,
    externalPostId: doc.externalPostId,
    postPreview: doc.postPreview,
    participantId: doc.participantId,
    participantName: doc.participantName,
    participantUsername: doc.participantUsername,
    participantAvatarUrl: doc.participantAvatarUrl,
    lastMessageText: doc.lastMessageText,
    lastMessageAt: doc.lastMessageAt.toISOString(),
    unreadCount: doc.unreadCount || 0,
    isRead: doc.isRead,
    status: doc.status ?? "open",
    assignedToUserId: doc.assignedToUserId ?? null,
    assignedToName: doc.assignedToName ?? null,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    messagingWindowExpiresAt: windowExp,
    canReplyWithinWindow,
  };
}

function serializeMessage(doc: InboxMessageDoc): SerializedInboxMessage {
  return {
    id: doc._id!.toHexString(),
    threadId: doc.threadId.toHexString(),
    platform: doc.platform,
    channelType: doc.channelType,
    externalMessageId: doc.externalMessageId,
    parentExternalId: doc.parentExternalId || null,
    senderId: doc.senderId,
    senderName: doc.senderName,
    senderUsername: doc.senderUsername,
    senderAvatarUrl: doc.senderAvatarUrl,
    isIncoming: doc.isIncoming,
    text: doc.text,
    attachments: doc.attachments || [],
    status: doc.status,
    sentAt: doc.sentAt.toISOString(),
  };
}

function formatPermissionHint(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  if (msg.includes("pages_read_user_content")) {
    return "Requires 'pages_read_user_content' permission. First add it under Meta for Developers → Use Cases → Manage everything on your Page → Customize, then select it in Facebook Login for Business → Configurations and reconnect.";
  }
  if (msg.includes("pages_messaging")) {
    return "Requires 'pages_messaging' permission. Enable Messenger / Engage with customers under Meta for Developers → Use Cases, then add it to Configurations and reconnect.";
  }
  if (msg.includes("instagram_manage_comments")) {
    return "Requires 'instagram_manage_comments' permission in Meta for Developers → Configurations.";
  }
  if (msg.includes("instagram_manage_messages")) {
    return "Requires 'instagram_manage_messages' permission in Meta for Developers → Configurations.";
  }
  return msg;
}

async function resolvePageTokenForConnection(
  conn: SocialConnectionDoc
): Promise<{ pageId?: string; pageToken: string }> {
  const storedToken = decryptSecret(conn.encryptedAccessToken);
  const pageId =
    conn.platform === "facebook"
      ? conn.externalAccountId
      : conn.linkedPageId;

  if (!pageId) {
    return { pageToken: storedToken };
  }

  const candidateTokens = [storedToken];
  if (conn.encryptedUserToken) {
    const userTok = decryptSecret(conn.encryptedUserToken);
    if (userTok && userTok !== storedToken) candidateTokens.push(userTok);
  }

  for (const tok of candidateTokens) {
    try {
      const res = await metaGraphFetch<{ access_token?: string }>(
        `/${pageId}`,
        {
          host: "facebook",
          method: "GET",
          query: { fields: "access_token" },
          accessToken: tok,
        }
      );
      if (res.access_token) {
        return { pageId, pageToken: res.access_token };
      }
    } catch {
      // Fallback safely
    }

    try {
      const accountsRes = await metaGraphFetch<{
        data?: Array<{ id: string; access_token?: string }>;
      }>("/me/accounts", {
        host: "facebook",
        method: "GET",
        query: { fields: "id,access_token", limit: 100 },
        accessToken: tok,
      });
      const matched = (accountsRes.data || []).find(
        (p) => p.id === pageId && p.access_token
      );
      if (matched?.access_token) {
        return { pageId, pageToken: matched.access_token };
      }
    } catch {
      // Fallback safely
    }
  }

  return { pageId, pageToken: storedToken };
}

/**
 * Atomically upserts an inbox thread + deduplicated message, incrementing unreadCount
 * ONLY when a genuinely new incoming item is inserted.
 */
async function upsertInboxItem(params: {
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
  externalMessageId: string;
  parentExternalId?: string | null;
  senderId: string;
  senderName: string;
  senderUsername?: string;
  senderAvatarUrl?: string;
  isIncoming: boolean;
  text: string;
  attachments?: InboxMessageAttachment[];
  status?: InboxMessageDoc["status"];
  sentAt: Date;
}): Promise<{ inserted: boolean; threadId: ObjectId }> {
  const { inboxThreads, inboxMessages } = await getCollections();
  const now = new Date();
  const snippet =
    params.text.trim() ||
    (params.attachments && params.attachments.length > 0
      ? `[${params.attachments[0].type || "Attachment"}]`
      : "(Empty message)");

  const messagingWindowExpiresAt =
    params.channelType === "dm" && params.isIncoming
      ? new Date(params.sentAt.getTime() + 24 * 60 * 60 * 1000)
      : undefined;

  const threadUpdate: Record<string, unknown> = {
    participantId: params.participantId,
    participantName: params.participantName,
    updatedAt: now,
  };
  if (params.participantUsername) {
    threadUpdate.participantUsername = params.participantUsername;
  }
  if (params.participantAvatarUrl) {
    threadUpdate.participantAvatarUrl = params.participantAvatarUrl;
  }
  if (params.externalPostId) {
    threadUpdate.externalPostId = params.externalPostId;
  }
  if (params.postPreview) {
    threadUpdate.postPreview = params.postPreview;
  }

  const existingThread = await inboxThreads.findOne({
    workspaceId: params.workspaceId,
    connectionId: params.connectionId,
    channelType: params.channelType,
    externalThreadId: params.externalThreadId,
  });

  let threadDoc: InboxThreadDoc | null = existingThread;
  const shouldAdvanceLast =
    !existingThread ||
    params.sentAt.getTime() >= existingThread.lastMessageAt.getTime();

  if (shouldAdvanceLast) {
    threadUpdate.lastMessageText = snippet;
    threadUpdate.lastMessageAt = params.sentAt;
  }

  if (
    messagingWindowExpiresAt &&
    (!existingThread?.messagingWindowExpiresAt ||
      messagingWindowExpiresAt.getTime() >
        existingThread.messagingWindowExpiresAt.getTime())
  ) {
    threadUpdate.messagingWindowExpiresAt = messagingWindowExpiresAt;
  }

  threadDoc = await inboxThreads.findOneAndUpdate(
    {
      workspaceId: params.workspaceId,
      connectionId: params.connectionId,
      channelType: params.channelType,
      externalThreadId: params.externalThreadId,
    },
    {
      $set: threadUpdate,
      $setOnInsert: {
        workspaceId: params.workspaceId,
        connectionId: params.connectionId,
        platform: params.platform,
        channelType: params.channelType,
        externalThreadId: params.externalThreadId,
        unreadCount: 0,
        isRead: !params.isIncoming,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  if (!threadDoc?._id) {
    throw new Error("Failed to resolve inbox thread.");
  }

  const msgRes = await inboxMessages.updateOne(
    {
      workspaceId: params.workspaceId,
      connectionId: params.connectionId,
      externalMessageId: params.externalMessageId,
    },
    {
      $setOnInsert: {
        workspaceId: params.workspaceId,
        connectionId: params.connectionId,
        threadId: threadDoc._id,
        platform: params.platform,
        channelType: params.channelType,
        externalMessageId: params.externalMessageId,
        parentExternalId: params.parentExternalId || null,
        senderId: params.senderId,
        senderName: params.senderName,
        senderUsername: params.senderUsername,
        senderAvatarUrl: params.senderAvatarUrl,
        isIncoming: params.isIncoming,
        text: params.text,
        attachments: params.attachments || [],
        status: params.status || (params.isIncoming ? "received" : "sent"),
        sentAt: params.sentAt,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  const inserted = Boolean(msgRes.upsertedCount && msgRes.upsertedCount > 0);
  if (inserted && params.isIncoming) {
    await inboxThreads.updateOne(
      { _id: threadDoc._id },
      {
        $inc: { unreadCount: 1 },
        $set: { isRead: false, updatedAt: now },
      }
    );
  }

  return { inserted, threadId: threadDoc._id };
}

interface IgCommentsNode {
  id: string;
  text?: string;
  username?: string;
  timestamp?: string;
  from?: { id?: string; username?: string };
  replies?: {
    data?: Array<{
      id: string;
      text?: string;
      username?: string;
      timestamp?: string;
      from?: { id?: string; username?: string };
    }>;
  };
}

interface FbCommentsNode {
  id: string;
  message?: string;
  created_time?: string;
  from?: { id?: string; name?: string; picture?: { data?: { url?: string } } };
  attachment?: { type?: string; media?: { image?: { src?: string } } };
  comments?: {
    data?: Array<{
      id: string;
      message?: string;
      created_time?: string;
      from?: {
        id?: string;
        name?: string;
        picture?: { data?: { url?: string } };
      };
    }>;
  };
}

interface ConversationApiMessage {
  id: string;
  message?: string;
  created_time?: string;
  from?: { id?: string; name?: string; username?: string; email?: string };
  attachments?: {
    data?: Array<{
      mime_type?: string;
      name?: string;
      image_data?: { url?: string };
      video_data?: { url?: string };
      file_url?: string;
    }>;
  };
}

interface ConversationApiItem {
  id: string;
  updated_time?: string;
  participants?: {
    data?: Array<{ id?: string; name?: string; username?: string }>;
  };
  messages?: {
    data?: ConversationApiMessage[];
  };
}

/**
 * Syncs recent Facebook & Instagram post comments and DMs into MongoDB with deduplication.
 */
export async function syncWorkspaceInbox(params: {
  workspaceId: string;
  connectionId?: string;
  channelType?: InboxChannelType;
}): Promise<{ newItemsCount: number; warnings: string[] }> {
  const { socialConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);

  const query: Record<string, unknown> = {
    workspaceId: wsId,
    status: "connected",
  };
  if (params.connectionId && ObjectId.isValid(params.connectionId)) {
    query._id = new ObjectId(params.connectionId);
  }

  const connections = await socialConnections.find(query).toArray();
  const warnings: string[] = [];
  let newItemsCount = 0;

  for (const conn of connections) {
    const syncComments =
      !params.channelType || params.channelType === "comment";
    const syncDms = !params.channelType || params.channelType === "dm";

    if (conn.platform === "instagram") {
      const token = decryptSecret(conn.encryptedAccessToken);
      const host: MetaHost =
        conn.authMethod === "instagram_login" ? "instagram" : "facebook";

      if (syncComments) {
        try {
          const mediaRes = await metaGraphFetch<{
            data?: Array<{
              id: string;
              caption?: string;
              media_type?: string;
              media_url?: string;
              thumbnail_url?: string;
              permalink?: string;
              timestamp?: string;
            }>;
          }>(`/${conn.externalAccountId}/media`, {
            host,
            method: "GET",
            query: {
              fields:
                "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
              limit: 8,
            },
            accessToken: token,
          });

          for (const media of mediaRes.data || []) {
            try {
              const commentsRes = await metaGraphFetch<{
                data?: IgCommentsNode[];
              }>(`/${media.id}/comments`, {
                host,
                method: "GET",
                query: {
                  fields:
                    "id,text,username,timestamp,from{id,username},replies{id,text,username,timestamp,from{id,username}}",
                  limit: 25,
                },
                accessToken: token,
              });

              const postPreview: InboxPostPreview = {
                caption: media.caption,
                mediaUrl: media.thumbnail_url || media.media_url,
                permalink: media.permalink,
                mediaType: media.media_type,
              };

              for (const c of commentsRes.data || []) {
                const senderName =
                  c.username || c.from?.username || "Instagram User";
                const senderId = c.from?.id || senderName;
                const isOwn = senderId === conn.externalAccountId;
                const res = await upsertInboxItem({
                  workspaceId: wsId,
                  connectionId: conn._id!,
                  platform: "instagram",
                  channelType: "comment",
                  externalThreadId: media.id,
                  externalPostId: media.id,
                  postPreview,
                  participantId: senderId,
                  participantName: `@${senderName}`,
                  participantUsername: senderName,
                  externalMessageId: c.id,
                  senderId,
                  senderName: isOwn ? conn.accountName : `@${senderName}`,
                  senderUsername: senderName,
                  isIncoming: !isOwn,
                  text: c.text || "",
                  sentAt: new Date(c.timestamp || Date.now()),
                });
                if (res.inserted) newItemsCount += 1;

                for (const reply of c.replies?.data || []) {
                  const rName =
                    reply.username || reply.from?.username || "Instagram User";
                  const rId = reply.from?.id || rName;
                  const rIsOwn = rId === conn.externalAccountId;
                  const rRes = await upsertInboxItem({
                    workspaceId: wsId,
                    connectionId: conn._id!,
                    platform: "instagram",
                    channelType: "comment",
                    externalThreadId: media.id,
                    externalPostId: media.id,
                    postPreview,
                    participantId: senderId,
                    participantName: `@${senderName}`,
                    participantUsername: senderName,
                    externalMessageId: reply.id,
                    parentExternalId: c.id,
                    senderId: rId,
                    senderName: rIsOwn ? conn.accountName : `@${rName}`,
                    senderUsername: rName,
                    isIncoming: !rIsOwn,
                    text: reply.text || "",
                    sentAt: new Date(reply.timestamp || Date.now()),
                  });
                  if (rRes.inserted) newItemsCount += 1;
                }
              }
            } catch (err) {
              if (err instanceof MetaApiError && err.isPermissionError) {
                warnings.push(
                  `Instagram Comments (${conn.accountName}): ${formatPermissionHint(
                    err,
                    "Requires instagram_manage_comments permission."
                  )}`
                );
                break;
              }
            }
          }
        } catch (err) {
          warnings.push(
            `Instagram Comments (${conn.accountName}): ${formatPermissionHint(
              err,
              "Sync failed"
            )}`
          );
        }
      }

      if (syncDms) {
        try {
          const { pageId, pageToken } = await resolvePageTokenForConnection(conn);
          const convNodeId =
            host === "facebook" && pageId ? pageId : conn.externalAccountId;
          const convRes = await metaGraphFetch<{ data?: ConversationApiItem[] }>(
            `/${convNodeId}/conversations`,
            {
              host,
              method: "GET",
              query: {
                platform: "instagram",
                fields:
                  "id,updated_time,participants,messages.limit(20){id,message,from,to,created_time,attachments{mime_type,name,image_data,video_data,file_url}}",
                limit: 15,
              },
              accessToken: host === "facebook" ? pageToken : token,
            }
          );

          for (const conv of convRes.data || []) {
            const customer = (conv.participants?.data || []).find(
              (p) =>
                p.id &&
                p.id !== conn.externalAccountId &&
                p.id !== conn.linkedPageId
            );
            const customerId = customer?.id || conv.id;
            const customerName =
              customer?.name ||
              (customer?.username ? `@${customer.username}` : "Instagram User");

            for (const m of conv.messages?.data || []) {
              const senderId = m.from?.id || customerId;
              const isIncoming =
                senderId !== conn.externalAccountId &&
                senderId !== conn.linkedPageId;
              const atts: InboxMessageAttachment[] = (
                m.attachments?.data || []
              ).map((a) => ({
                type: a.mime_type?.startsWith("image")
                  ? "image"
                  : a.mime_type?.startsWith("video")
                  ? "video"
                  : "file",
                url:
                  a.image_data?.url || a.video_data?.url || a.file_url || undefined,
                name: a.name,
              }));

              const res = await upsertInboxItem({
                workspaceId: wsId,
                connectionId: conn._id!,
                platform: "instagram",
                channelType: "dm",
                externalThreadId: conv.id,
                participantId: customerId,
                participantName: customerName,
                participantUsername: customer?.username,
                externalMessageId: m.id,
                senderId,
                senderName: isIncoming
                  ? m.from?.name || customerName
                  : conn.accountName,
                senderUsername: m.from?.username,
                isIncoming,
                text: m.message || "",
                attachments: atts,
                sentAt: new Date(m.created_time || Date.now()),
              });
              if (res.inserted) newItemsCount += 1;
            }
          }
        } catch (err) {
          warnings.push(
            `Instagram DMs (${conn.accountName}): ${formatPermissionHint(
              err,
              "Requires instagram_manage_messages permission"
            )}`
          );
        }
      }
    } else if (conn.platform === "facebook") {
      const { pageToken } = await resolvePageTokenForConnection(conn);

      if (syncComments) {
        try {
          const postsRes = await metaGraphFetch<{
            data?: Array<{
              id: string;
              message?: string;
              story?: string;
              full_picture?: string;
              permalink_url?: string;
            }>;
          }>(`/${conn.externalAccountId}/published_posts`, {
            host: "facebook",
            method: "GET",
            query: {
              fields: "id,message,story,full_picture,permalink_url",
              limit: 8,
            },
            accessToken: pageToken,
          });

          for (const post of postsRes.data || []) {
            try {
              const commentsRes = await metaGraphFetch<{
                data?: FbCommentsNode[];
              }>(`/${post.id}/comments`, {
                host: "facebook",
                method: "GET",
                query: {
                  fields:
                    "id,message,created_time,from{id,name,picture{url}},attachment{type,media{image{src}}},comments{id,message,created_time,from{id,name,picture{url}}}",
                  limit: 25,
                },
                accessToken: pageToken,
              });

              const postPreview: InboxPostPreview = {
                caption: post.message || post.story,
                mediaUrl: post.full_picture,
                permalink: post.permalink_url,
                mediaType: post.full_picture ? "IMAGE" : "STATUS",
              };

              for (const c of commentsRes.data || []) {
                const senderName = c.from?.name || "Facebook User";
                const senderId = c.from?.id || senderName;
                const avatar = c.from?.picture?.data?.url;
                const isOwn = senderId === conn.externalAccountId;
                const atts: InboxMessageAttachment[] = c.attachment?.media?.image
                  ?.src
                  ? [
                      {
                        type: c.attachment.type || "image",
                        url: c.attachment.media.image.src,
                      },
                    ]
                  : [];

                const res = await upsertInboxItem({
                  workspaceId: wsId,
                  connectionId: conn._id!,
                  platform: "facebook",
                  channelType: "comment",
                  externalThreadId: post.id,
                  externalPostId: post.id,
                  postPreview,
                  participantId: senderId,
                  participantName: senderName,
                  participantAvatarUrl: avatar,
                  externalMessageId: c.id,
                  senderId,
                  senderName: isOwn ? conn.accountName : senderName,
                  senderAvatarUrl: avatar,
                  isIncoming: !isOwn,
                  text: c.message || "",
                  attachments: atts,
                  sentAt: new Date(c.created_time || Date.now()),
                });
                if (res.inserted) newItemsCount += 1;

                for (const reply of c.comments?.data || []) {
                  const rName = reply.from?.name || "Facebook User";
                  const rId = reply.from?.id || rName;
                  const rAvatar = reply.from?.picture?.data?.url;
                  const rIsOwn = rId === conn.externalAccountId;
                  const rRes = await upsertInboxItem({
                    workspaceId: wsId,
                    connectionId: conn._id!,
                    platform: "facebook",
                    channelType: "comment",
                    externalThreadId: post.id,
                    externalPostId: post.id,
                    postPreview,
                    participantId: senderId,
                    participantName: senderName,
                    participantAvatarUrl: avatar,
                    externalMessageId: reply.id,
                    parentExternalId: c.id,
                    senderId: rId,
                    senderName: rIsOwn ? conn.accountName : rName,
                    senderAvatarUrl: rAvatar,
                    isIncoming: !rIsOwn,
                    text: reply.message || "",
                    sentAt: new Date(reply.created_time || Date.now()),
                  });
                  if (rRes.inserted) newItemsCount += 1;
                }
              }
            } catch (err) {
              if (err instanceof MetaApiError && err.isPermissionError) {
                warnings.push(
                  `Facebook Comments (${conn.accountName}): ${formatPermissionHint(
                    err,
                    "Requires pages_read_user_content permission."
                  )}`
                );
                break;
              }
            }
          }
        } catch (err) {
          warnings.push(
            `Facebook Comments (${conn.accountName}): ${formatPermissionHint(
              err,
              "Sync failed"
            )}`
          );
        }
      }

      if (syncDms) {
        try {
          const convRes = await metaGraphFetch<{ data?: ConversationApiItem[] }>(
            `/${conn.externalAccountId}/conversations`,
            {
              host: "facebook",
              method: "GET",
              query: {
                fields:
                  "id,updated_time,participants,messages.limit(20){id,message,from,to,created_time,attachments{mime_type,name,image_data,video_data,file_url}}",
                limit: 15,
              },
              accessToken: pageToken,
            }
          );

          for (const conv of convRes.data || []) {
            const customer = (conv.participants?.data || []).find(
              (p) => p.id && p.id !== conn.externalAccountId
            );
            const customerId = customer?.id || conv.id;
            const customerName = customer?.name || "Facebook User";

            for (const m of conv.messages?.data || []) {
              const senderId = m.from?.id || customerId;
              const isIncoming = senderId !== conn.externalAccountId;
              const atts: InboxMessageAttachment[] = (
                m.attachments?.data || []
              ).map((a) => ({
                type: a.mime_type?.startsWith("image")
                  ? "image"
                  : a.mime_type?.startsWith("video")
                  ? "video"
                  : "file",
                url:
                  a.image_data?.url || a.video_data?.url || a.file_url || undefined,
                name: a.name,
              }));

              const res = await upsertInboxItem({
                workspaceId: wsId,
                connectionId: conn._id!,
                platform: "facebook",
                channelType: "dm",
                externalThreadId: conv.id,
                participantId: customerId,
                participantName: customerName,
                externalMessageId: m.id,
                senderId,
                senderName: isIncoming
                  ? m.from?.name || customerName
                  : conn.accountName,
                isIncoming,
                text: m.message || "",
                attachments: atts,
                sentAt: new Date(m.created_time || Date.now()),
              });
              if (res.inserted) newItemsCount += 1;
            }
          }
        } catch (err) {
          warnings.push(
            `Facebook Messages (${conn.accountName}): ${formatPermissionHint(
              err,
              "Requires pages_messaging permission"
            )}`
          );
        }
      }
    }
  }

  return { newItemsCount, warnings };
}

export async function listWorkspaceInbox(params: {
  workspaceId: string;
  filter?: InboxFilterBucket;
  connectionId?: string;
  unreadOnly?: boolean;
  dateRange?: "all" | "today" | "7d" | "30d";
  search?: string;
}): Promise<{ threads: SerializedInboxThread[]; counts: InboxListCounts }> {
  const { inboxThreads, socialConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);

  const [allWorkspaceThreads, connections] = await Promise.all([
    inboxThreads.find({ workspaceId: wsId }).sort({ lastMessageAt: -1 }).toArray(),
    socialConnections
      .find({ workspaceId: wsId, status: { $ne: "disconnected" } })
      .toArray(),
  ]);

  const connMap = new Map(connections.map((c) => [c._id!.toHexString(), c]));
  const counts: InboxListCounts = {
    all: allWorkspaceThreads.length,
    igComments: 0,
    fbComments: 0,
    igDms: 0,
    fbMessages: 0,
    totalUnread: 0,
  };

  for (const t of allWorkspaceThreads) {
    counts.totalUnread += t.unreadCount || 0;
    if (t.platform === "instagram" && t.channelType === "comment") {
      counts.igComments += 1;
    } else if (t.platform === "facebook" && t.channelType === "comment") {
      counts.fbComments += 1;
    } else if (t.platform === "instagram" && t.channelType === "dm") {
      counts.igDms += 1;
    } else if (t.platform === "facebook" && t.channelType === "dm") {
      counts.fbMessages += 1;
    }
  }

  const nowMs = Date.now();
  const dateCutoffMs =
    params.dateRange === "today"
      ? new Date().setHours(0, 0, 0, 0)
      : params.dateRange === "7d"
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : params.dateRange === "30d"
      ? nowMs - 30 * 24 * 60 * 60 * 1000
      : 0;

  const searchLower = params.search?.trim().toLowerCase() || "";

  const filtered = allWorkspaceThreads.filter((t) => {
    if (params.filter === "ig_comments") {
      if (t.platform !== "instagram" || t.channelType !== "comment") return false;
    } else if (params.filter === "fb_comments") {
      if (t.platform !== "facebook" || t.channelType !== "comment") return false;
    } else if (params.filter === "ig_dms") {
      if (t.platform !== "instagram" || t.channelType !== "dm") return false;
    } else if (params.filter === "fb_messages") {
      if (t.platform !== "facebook" || t.channelType !== "dm") return false;
    }

    if (
      params.connectionId &&
      t.connectionId.toHexString() !== params.connectionId
    ) {
      return false;
    }

    if (params.unreadOnly && t.isRead && (t.unreadCount || 0) === 0) {
      return false;
    }

    if (dateCutoffMs > 0 && t.lastMessageAt.getTime() < dateCutoffMs) {
      return false;
    }

    if (searchLower) {
      const hay = `${t.participantName} ${t.participantUsername || ""} ${t.lastMessageText} ${t.postPreview?.caption || ""}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }

    return true;
  });

  return {
    threads: filtered.map((d) => serializeThread(d, connMap)),
    counts,
  };
}

export async function getInboxThreadMessages(params: {
  workspaceId: string;
  threadId: string;
  markRead?: boolean;
}): Promise<{
  thread: SerializedInboxThread;
  messages: SerializedInboxMessage[];
}> {
  if (!ObjectId.isValid(params.threadId)) {
    throw new Error("Invalid inbox thread ID.");
  }
  const { inboxThreads, inboxMessages, socialConnections } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const tId = new ObjectId(params.threadId);

  const threadDoc = await inboxThreads.findOne({ _id: tId, workspaceId: wsId });
  if (!threadDoc) {
    throw new Error("Conversation not found in this workspace.");
  }

  if (params.markRead !== false && (!threadDoc.isRead || threadDoc.unreadCount > 0)) {
    await inboxThreads.updateOne(
      { _id: tId, workspaceId: wsId },
      { $set: { isRead: true, unreadCount: 0, updatedAt: new Date() } }
    );
    threadDoc.isRead = true;
    threadDoc.unreadCount = 0;
  }

  const [msgDocs, conn] = await Promise.all([
    inboxMessages
      .find({ workspaceId: wsId, threadId: tId })
      .sort({ sentAt: 1 })
      .toArray(),
    socialConnections.findOne({ _id: threadDoc.connectionId, workspaceId: wsId }),
  ]);

  const connMap = new Map<string, SocialConnectionDoc>();
  if (conn?._id) connMap.set(conn._id.toHexString(), conn);

  return {
    thread: serializeThread(threadDoc, connMap),
    messages: msgDocs.map(serializeMessage),
  };
}

/**
 * Replies to an Instagram/Facebook comment thread or sends a Messenger/IG DM reply.
 */
export async function replyToInboxThread(params: {
  workspaceId: string;
  threadId: string;
  text: string;
  replyToCommentId?: string;
  mediaAssetId?: string;
  requestOrigin?: string;
}): Promise<SerializedInboxMessage> {
  if (!ObjectId.isValid(params.threadId)) {
    throw new Error("Invalid inbox thread ID.");
  }
  const trimmedText = params.text.trim();
  if (!trimmedText && !params.mediaAssetId) {
    throw new Error("Enter a reply message or attach an image.");
  }

  const { inboxThreads, inboxMessages, socialConnections } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const tId = new ObjectId(params.threadId);

  const thread = await inboxThreads.findOne({ _id: tId, workspaceId: wsId });
  if (!thread) {
    throw new Error("Conversation not found in this workspace.");
  }

  const conn = await socialConnections.findOne({
    _id: thread.connectionId,
    workspaceId: wsId,
    status: { $ne: "disconnected" },
  });
  if (!conn) {
    throw new Error("Connected social account was removed or disconnected.");
  }

  const now = new Date();
  const { pageId, pageToken } = await resolvePageTokenForConnection(conn);
  const host: MetaHost =
    conn.platform === "instagram" && conn.authMethod === "instagram_login"
      ? "instagram"
      : "facebook";

  let sentExternalId = `local_${now.getTime()}`;
  const sentAttachments: InboxMessageAttachment[] = [];

  if (thread.channelType === "comment") {
    if (!trimmedText) {
      throw new Error("Comment replies require text.");
    }

    if (thread.platform === "instagram") {
      const targetCommentId = params.replyToCommentId;
      let resolvedParentId = targetCommentId;
      if (!resolvedParentId) {
        const latestCustomerComment = await inboxMessages.findOne(
          {
            workspaceId: wsId,
            threadId: tId,
            isIncoming: true,
            parentExternalId: null,
          },
          { sort: { sentAt: -1 } }
        );
        resolvedParentId = latestCustomerComment?.externalMessageId;
      }
      if (!resolvedParentId) {
        throw new Error(
          "Select a comment on this Instagram post to send a reply."
        );
      }

      const res = await metaGraphFetch<{ id?: string }>(
        `/${resolvedParentId}/replies`,
        {
          host,
          method: "POST",
          body: new URLSearchParams({ message: trimmedText }),
          accessToken: decryptSecret(conn.encryptedAccessToken),
        }
      );
      sentExternalId = res.id || sentExternalId;

      await upsertInboxItem({
        workspaceId: wsId,
        connectionId: conn._id!,
        platform: "instagram",
        channelType: "comment",
        externalThreadId: thread.externalThreadId,
        externalPostId: thread.externalPostId,
        participantId: thread.participantId,
        participantName: thread.participantName,
        externalMessageId: sentExternalId,
        parentExternalId: resolvedParentId,
        senderId: conn.externalAccountId,
        senderName: conn.accountName,
        senderUsername: conn.username,
        isIncoming: false,
        text: trimmedText,
        status: "sent",
        sentAt: now,
      });
    } else {
      const targetId = params.replyToCommentId || thread.externalPostId;
      if (!targetId) {
        throw new Error("Missing target Facebook post or comment ID.");
      }

      const res = await metaGraphFetch<{ id?: string }>(
        `/${targetId}/comments`,
        {
          host: "facebook",
          method: "POST",
          body: new URLSearchParams({ message: trimmedText }),
          accessToken: pageToken,
        }
      );
      sentExternalId = res.id || sentExternalId;

      await upsertInboxItem({
        workspaceId: wsId,
        connectionId: conn._id!,
        platform: "facebook",
        channelType: "comment",
        externalThreadId: thread.externalThreadId,
        externalPostId: thread.externalPostId,
        participantId: thread.participantId,
        participantName: thread.participantName,
        externalMessageId: sentExternalId,
        parentExternalId: params.replyToCommentId || null,
        senderId: conn.externalAccountId,
        senderName: conn.accountName,
        isIncoming: false,
        text: trimmedText,
        status: "sent",
        sentAt: now,
      });
    }
  } else {
    // DM Reply (Messenger / Instagram Direct)
    if (
      thread.messagingWindowExpiresAt &&
      thread.messagingWindowExpiresAt.getTime() < now.getTime()
    ) {
      throw new Error(
        "Meta's 24-hour standard messaging window has expired for this conversation. Wait for the user to send a new message before replying."
      );
    }

    const sendNodeId =
      thread.platform === "facebook"
        ? conn.externalAccountId
        : host === "facebook" && pageId
        ? pageId
        : conn.externalAccountId;
    const sendToken =
      thread.platform === "facebook" || host === "facebook"
        ? pageToken
        : decryptSecret(conn.encryptedAccessToken);

    if (params.mediaAssetId) {
      const [asset] = await getWorkspaceMediaAssets(params.workspaceId, [
        params.mediaAssetId,
      ]);
      const signed = buildSignedMetaMediaUrl(
        asset._id!.toHexString(),
        params.requestOrigin
      );
      if (!signed.isPublicHttps) {
        throw new Error(
          "Sending image attachments in Meta DMs requires a publicly reachable HTTPS APP_PUBLIC_URL."
        );
      }

      const mediaType = asset.mediaType === "video" ? "video" : "image";
      const res = await metaGraphFetch<{ message_id?: string }>(
        `/${sendNodeId}/messages`,
        {
          host,
          method: "POST",
          body: {
            recipient: { id: thread.participantId },
            messaging_type: "RESPONSE",
            message: {
              attachment: {
                type: mediaType,
                payload: { url: signed.url, is_reusable: false },
              },
            },
          },
          accessToken: sendToken,
        }
      );
      sentExternalId = res.message_id || sentExternalId;
      sentAttachments.push({
        type: mediaType,
        url: signed.url,
        name: asset.originalName,
      });
    }

    if (trimmedText) {
      const res = await metaGraphFetch<{ message_id?: string }>(
        `/${sendNodeId}/messages`,
        {
          host,
          method: "POST",
          body: {
            recipient: { id: thread.participantId },
            messaging_type: "RESPONSE",
            message: { text: trimmedText },
          },
          accessToken: sendToken,
        }
      );
      sentExternalId = res.message_id || sentExternalId;
    }

    await upsertInboxItem({
      workspaceId: wsId,
      connectionId: conn._id!,
      platform: thread.platform,
      channelType: "dm",
      externalThreadId: thread.externalThreadId,
      participantId: thread.participantId,
      participantName: thread.participantName,
      externalMessageId: sentExternalId,
      senderId: conn.externalAccountId,
      senderName: conn.accountName,
      senderUsername: conn.username,
      isIncoming: false,
      text: trimmedText,
      attachments: sentAttachments,
      status: "sent",
      sentAt: now,
    });
  }

  await inboxThreads.updateOne(
    { _id: tId, workspaceId: wsId },
    {
      $set: {
        isRead: true,
        unreadCount: 0,
        lastMessageText: trimmedText || "[Attachment]",
        lastMessageAt: now,
        updatedAt: now,
      },
    }
  );

  const saved = await inboxMessages.findOne({
    workspaceId: wsId,
    threadId: tId,
    externalMessageId: sentExternalId,
  });

  if (!saved) {
    throw new Error("Reply sent, but record could not be loaded.");
  }

  return serializeMessage(saved);
}

/**
 * Deletes a Facebook or Instagram comment directly via Meta Graph API v27.0.
 */
export async function deleteInboxComment(params: {
  workspaceId: string;
  messageId: string;
}): Promise<{ deletedId: string }> {
  if (!ObjectId.isValid(params.messageId)) {
    throw new Error("Invalid comment ID.");
  }

  const { inboxMessages, inboxThreads, socialConnections } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const msgId = new ObjectId(params.messageId);

  const msg = await inboxMessages.findOne({
    _id: msgId,
    workspaceId: wsId,
    channelType: "comment",
  });
  if (!msg) {
    throw new Error("Comment not found in this workspace.");
  }

  const conn = await socialConnections.findOne({
    _id: msg.connectionId,
    workspaceId: wsId,
  });
  if (!conn) {
    throw new Error("Connected account not found.");
  }

  const { pageToken } = await resolvePageTokenForConnection(conn);
  const host: MetaHost =
    msg.platform === "instagram" && conn.authMethod === "instagram_login"
      ? "instagram"
      : "facebook";
  const token =
    msg.platform === "facebook"
      ? pageToken
      : decryptSecret(conn.encryptedAccessToken);

  await metaGraphFetch<{ success?: boolean }>(`/${msg.externalMessageId}`, {
    host,
    method: "DELETE",
    accessToken: token,
  });

  await inboxMessages.deleteMany({
    workspaceId: wsId,
    threadId: msg.threadId,
    $or: [
      { _id: msgId },
      { parentExternalId: msg.externalMessageId },
    ],
  });

  const latestRemaining = await inboxMessages.findOne(
    { workspaceId: wsId, threadId: msg.threadId },
    { sort: { sentAt: -1 } }
  );

  if (latestRemaining) {
    await inboxThreads.updateOne(
      { _id: msg.threadId, workspaceId: wsId },
      {
        $set: {
          lastMessageText: latestRemaining.text,
          lastMessageAt: latestRemaining.sentAt,
          updatedAt: new Date(),
        },
      }
    );
  } else {
    await inboxThreads.deleteOne({ _id: msg.threadId, workspaceId: wsId });
  }

  return { deletedId: params.messageId };
}

/**
 * Verifies Meta's X-Hub-Signature-256 HMAC header using timing-safe comparison.
 */
export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const providedHex = signatureHeader.slice("sha256=".length).trim();
  const expectedHex = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

interface MetaWebhookMessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    attachments?: Array<{
      type?: string;
      payload?: { url?: string };
    }>;
  };
  delivery?: { mids?: string[]; watermark?: number };
  read?: { watermark?: number };
}

interface MetaWebhookChangeEvent {
  field?: string;
  value?: {
    item?: string;
    verb?: string;
    comment_id?: string;
    parent_id?: string;
    post_id?: string;
    id?: string;
    text?: string;
    message?: string;
    created_time?: number;
    from?: { id?: string; name?: string; username?: string };
    media?: { id?: string; media_product_type?: string };
  };
}

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    messaging?: MetaWebhookMessagingEvent[];
    changes?: MetaWebhookChangeEvent[];
  }>;
}

/**
 * Validates per-workspace Meta App Secret signature on incoming Webhook payloads
 * and ingests new comments, replies, DMs, and delivery/read updates cleanly.
 */
export async function processMetaWebhookEvent(params: {
  rawBody: string;
  signatureHeader: string | null;
}): Promise<{ processed: number }> {
  const payload = JSON.parse(params.rawBody) as MetaWebhookPayload;
  const entries = payload.entry || [];
  if (entries.length === 0) return { processed: 0 };

  const { socialConnections, metaAppConfigs, inboxMessages } =
    await getCollections();

  const entryIds = Array.from(
    new Set(entries.map((e) => e.id).filter((id): id is string => Boolean(id)))
  );
  if (entryIds.length === 0) return { processed: 0 };

  const matchedConns = await socialConnections
    .find({
      $or: [
        { externalAccountId: { $in: entryIds } },
        { linkedPageId: { $in: entryIds } },
      ],
      status: { $ne: "disconnected" },
    })
    .toArray();

  if (matchedConns.length === 0) {
    return { processed: 0 };
  }

  // Verify X-Hub-Signature-256 against the owning workspace App Secret(s)
  const wsIds = Array.from(
    new Set(matchedConns.map((c) => c.workspaceId.toHexString()))
  ).map((id) => new ObjectId(id));

  const appConfigs = await metaAppConfigs
    .find({ workspaceId: { $in: wsIds } })
    .toArray();

  const verifiedWorkspaceIds = new Set<string>();
  for (const cfg of appConfigs) {
    const secret = decryptSecret(cfg.encryptedAppSecret);
    if (verifyMetaWebhookSignature(params.rawBody, params.signatureHeader, secret)) {
      verifiedWorkspaceIds.add(cfg.workspaceId.toHexString());
    }
  }

  if (verifiedWorkspaceIds.size === 0) {
    throw new Error("Invalid Meta webhook signature.");
  }

  let processed = 0;

  for (const entry of entries) {
    if (!entry.id) continue;
    const expectedPlatform: SocialPlatform | null =
      payload.object === "instagram"
        ? "instagram"
        : payload.object === "page"
        ? "facebook"
        : null;
    const targetConns = matchedConns.filter(
      (c) =>
        verifiedWorkspaceIds.has(c.workspaceId.toHexString()) &&
        (!expectedPlatform || c.platform === expectedPlatform) &&
        (c.externalAccountId === entry.id || c.linkedPageId === entry.id)
    );

    for (const conn of targetConns) {
      // 1. Direct Messages (Messenger / Instagram DM)
      for (const msgEvent of entry.messaging || []) {
        if (msgEvent.read?.watermark) {
          await inboxMessages.updateMany(
            {
              workspaceId: conn.workspaceId,
              connectionId: conn._id,
              channelType: "dm",
              isIncoming: false,
              sentAt: { $lte: new Date(msgEvent.read.watermark) },
            },
            { $set: { status: "read" } }
          );
          continue;
        }
        if (msgEvent.delivery?.mids?.length) {
          await inboxMessages.updateMany(
            {
              workspaceId: conn.workspaceId,
              connectionId: conn._id,
              externalMessageId: { $in: msgEvent.delivery.mids },
            },
            { $set: { status: "delivered" } }
          );
          continue;
        }

        const msg = msgEvent.message;
        if (!msg?.mid) continue;

        const isEcho = Boolean(msg.is_echo);
        const senderId = msgEvent.sender?.id || "unknown";
        const recipientId = msgEvent.recipient?.id || "unknown";
        const customerId = isEcho ? recipientId : senderId;
        const sentAt = new Date(msgEvent.timestamp || Date.now());
        const atts: InboxMessageAttachment[] = (msg.attachments || []).map(
          (a) => ({
            type: a.type || "attachment",
            url: a.payload?.url,
          })
        );

        const res = await upsertInboxItem({
          workspaceId: conn.workspaceId,
          connectionId: conn._id!,
          platform: payload.object === "instagram" ? "instagram" : conn.platform,
          channelType: "dm",
          externalThreadId: `dm_${customerId}`,
          participantId: customerId,
          participantName:
            payload.object === "instagram"
              ? `Instagram User ${customerId.slice(-4)}`
              : `Messenger User ${customerId.slice(-4)}`,
          externalMessageId: msg.mid,
          senderId,
          senderName: isEcho
            ? conn.accountName
            : `User ${customerId.slice(-4)}`,
          isIncoming: !isEcho,
          text: msg.text || "",
          attachments: atts,
          status: isEcho ? "sent" : "received",
          sentAt,
        });
        if (res.inserted) processed += 1;
      }

      // 2. Post Comments & Replies
      for (const ch of entry.changes || []) {
        const val = ch.value;
        if (!val) continue;

        if (
          ch.field === "feed" &&
          val.item === "comment" &&
          conn.platform === "facebook" &&
          val.verb !== "remove" &&
          val.comment_id &&
          val.post_id
        ) {
          const senderId = val.from?.id || "fb_user";
          const senderName = val.from?.name || "Facebook User";
          const isOwn = senderId === conn.externalAccountId;
          const res = await upsertInboxItem({
            workspaceId: conn.workspaceId,
            connectionId: conn._id!,
            platform: "facebook",
            channelType: "comment",
            externalThreadId: val.post_id,
            externalPostId: val.post_id,
            participantId: senderId,
            participantName: senderName,
            externalMessageId: val.comment_id,
            parentExternalId:
              val.parent_id && val.parent_id !== val.post_id
                ? val.parent_id
                : null,
            senderId,
            senderName: isOwn ? conn.accountName : senderName,
            isIncoming: !isOwn,
            text: val.message || "",
            sentAt: new Date(
              val.created_time ? val.created_time * 1000 : Date.now()
            ),
          });
          if (res.inserted) {
            processed += 1;
            if (!isOwn) {
              void processIncomingCommentAutomation({
                workspaceId: conn.workspaceId.toHexString(),
                connection: conn,
                platform: "facebook",
                externalPostId: val.post_id,
                commentId: val.comment_id,
                commentText: val.message || "",
              }).catch(() => {});
            }
          }
        }

        if (
          ch.field === "comments" &&
          conn.platform === "instagram" &&
          val.id &&
          val.media?.id
        ) {
          const senderUsername = val.from?.username || "instagram_user";
          const senderId = val.from?.id || senderUsername;
          const isOwn = senderId === conn.externalAccountId;
          const res = await upsertInboxItem({
            workspaceId: conn.workspaceId,
            connectionId: conn._id!,
            platform: "instagram",
            channelType: "comment",
            externalThreadId: val.media.id,
            externalPostId: val.media.id,
            participantId: senderId,
            participantName: `@${senderUsername}`,
            participantUsername: senderUsername,
            externalMessageId: val.id,
            parentExternalId: val.parent_id || null,
            senderId,
            senderName: isOwn ? conn.accountName : `@${senderUsername}`,
            senderUsername,
            isIncoming: !isOwn,
            text: val.text || "",
            sentAt: new Date(
              val.created_time ? val.created_time * 1000 : Date.now()
            ),
          });
          if (res.inserted) {
            processed += 1;
            if (!isOwn) {
              void processIncomingCommentAutomation({
                workspaceId: conn.workspaceId.toHexString(),
                connection: conn,
                platform: "instagram",
                externalPostId: val.media.id,
                commentId: val.id,
                commentText: val.text || "",
              }).catch(() => {});
            }
          }
        }
      }
    }
  }

  return { processed };
}

/**
 * Subscribes connected workspace Facebook Pages to real-time Meta webhooks
 * via POST /{page-id}/subscribed_apps.
 */
export async function subscribeWorkspaceWebhooks(
  workspaceId: string
): Promise<{ subscribedCount: number; errors: string[] }> {
  const { socialConnections } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const conns = await socialConnections
    .find({ workspaceId: wsId, platform: "facebook", status: "connected" })
    .toArray();

  let subscribedCount = 0;
  const errors: string[] = [];

  for (const conn of conns) {
    try {
      const { pageToken } = await resolvePageTokenForConnection(conn);
      await metaGraphFetch<{ success?: boolean }>(
        `/${conn.externalAccountId}/subscribed_apps`,
        {
          host: "facebook",
          method: "POST",
          body: {
            subscribed_fields: [
              "messages",
              "messaging_postbacks",
              "message_deliveries",
              "message_reads",
              "feed",
            ],
          },
          accessToken: pageToken,
        }
      );
      subscribedCount += 1;
    } catch (err) {
      safeLog("warn", "meta.webhook.subscribe_failed", {
        workspaceId,
        pageId: conn.externalAccountId,
        message: err instanceof Error ? err.message : "unknown",
      });
      errors.push(
        `${conn.accountName}: ${
          err instanceof Error ? err.message : "Subscription failed"
        }`
      );
    }
  }

  return { subscribedCount, errors };
}

/**
 * Fetches and persists comments & replies for a single Instagram or Facebook post
 * so comments open contextually inside the platform post modal.
 */
export async function getOrSyncPostComments(params: {
  workspaceId: string;
  connectionId: string;
  externalPostId: string;
  sync?: boolean;
  postPreview?: InboxPostPreview;
}): Promise<{
  threadId: string | null;
  comments: SerializedInboxMessage[];
  warning: string | null;
}> {
  if (!ObjectId.isValid(params.connectionId)) {
    throw new Error("Invalid connection ID.");
  }

  const { socialConnections, inboxThreads, inboxMessages } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const connId = new ObjectId(params.connectionId);

  const conn = await socialConnections.findOne({
    _id: connId,
    workspaceId: wsId,
    status: { $ne: "disconnected" },
  });
  if (!conn) {
    throw new Error("Connected account not found in this workspace.");
  }

  let warning: string | null = null;
  if (params.sync !== false) {
    try {
      if (conn.platform === "instagram") {
        const token = decryptSecret(conn.encryptedAccessToken);
        const host: MetaHost =
          conn.authMethod === "instagram_login" ? "instagram" : "facebook";
        const commentsRes = await metaGraphFetch<{ data?: IgCommentsNode[] }>(
          `/${params.externalPostId}/comments`,
          {
            host,
            method: "GET",
            query: {
              fields:
                "id,text,username,timestamp,from{id,username},replies{id,text,username,timestamp,from{id,username}}",
              limit: 50,
            },
            accessToken: token,
          }
        );

        for (const c of commentsRes.data || []) {
          const senderName = c.username || c.from?.username || "Instagram User";
          const senderId = c.from?.id || senderName;
          const isOwn = senderId === conn.externalAccountId;
          await upsertInboxItem({
            workspaceId: wsId,
            connectionId: conn._id!,
            platform: "instagram",
            channelType: "comment",
            externalThreadId: params.externalPostId,
            externalPostId: params.externalPostId,
            postPreview: params.postPreview,
            participantId: senderId,
            participantName: `@${senderName}`,
            participantUsername: senderName,
            externalMessageId: c.id,
            senderId,
            senderName: isOwn ? conn.accountName : `@${senderName}`,
            senderUsername: senderName,
            isIncoming: !isOwn,
            text: c.text || "",
            sentAt: new Date(c.timestamp || Date.now()),
          });

          for (const reply of c.replies?.data || []) {
            const rName =
              reply.username || reply.from?.username || "Instagram User";
            const rId = reply.from?.id || rName;
            const rIsOwn = rId === conn.externalAccountId;
            await upsertInboxItem({
              workspaceId: wsId,
              connectionId: conn._id!,
              platform: "instagram",
              channelType: "comment",
              externalThreadId: params.externalPostId,
              externalPostId: params.externalPostId,
              postPreview: params.postPreview,
              participantId: senderId,
              participantName: `@${senderName}`,
              participantUsername: senderName,
              externalMessageId: reply.id,
              parentExternalId: c.id,
              senderId: rId,
              senderName: rIsOwn ? conn.accountName : `@${rName}`,
              senderUsername: rName,
              isIncoming: !rIsOwn,
              text: reply.text || "",
              sentAt: new Date(reply.timestamp || Date.now()),
            });
          }
        }
      } else {
        const { pageToken } = await resolvePageTokenForConnection(conn);
        const commentsRes = await metaGraphFetch<{ data?: FbCommentsNode[] }>(
          `/${params.externalPostId}/comments`,
          {
            host: "facebook",
            method: "GET",
            query: {
              fields:
                "id,message,created_time,from{id,name,picture{url}},attachment{type,media{image{src}}},comments{id,message,created_time,from{id,name,picture{url}}}",
              limit: 50,
            },
            accessToken: pageToken,
          }
        );

        for (const c of commentsRes.data || []) {
          const senderName = c.from?.name || "Facebook User";
          const senderId = c.from?.id || senderName;
          const avatar = c.from?.picture?.data?.url;
          const isOwn = senderId === conn.externalAccountId;
          const atts: InboxMessageAttachment[] = c.attachment?.media?.image?.src
            ? [
                {
                  type: c.attachment.type || "image",
                  url: c.attachment.media.image.src,
                },
              ]
            : [];

          await upsertInboxItem({
            workspaceId: wsId,
            connectionId: conn._id!,
            platform: "facebook",
            channelType: "comment",
            externalThreadId: params.externalPostId,
            externalPostId: params.externalPostId,
            postPreview: params.postPreview,
            participantId: senderId,
            participantName: senderName,
            participantAvatarUrl: avatar,
            externalMessageId: c.id,
            senderId,
            senderName: isOwn ? conn.accountName : senderName,
            senderAvatarUrl: avatar,
            isIncoming: !isOwn,
            text: c.message || "",
            attachments: atts,
            sentAt: new Date(c.created_time || Date.now()),
          });

          for (const reply of c.comments?.data || []) {
            const rName = reply.from?.name || "Facebook User";
            const rId = reply.from?.id || rName;
            const rAvatar = reply.from?.picture?.data?.url;
            const rIsOwn = rId === conn.externalAccountId;
            await upsertInboxItem({
              workspaceId: wsId,
              connectionId: conn._id!,
              platform: "facebook",
              channelType: "comment",
              externalThreadId: params.externalPostId,
              externalPostId: params.externalPostId,
              postPreview: params.postPreview,
              participantId: senderId,
              participantName: senderName,
              participantAvatarUrl: avatar,
              externalMessageId: reply.id,
              parentExternalId: c.id,
              senderId: rId,
              senderName: rIsOwn ? conn.accountName : rName,
              senderAvatarUrl: rAvatar,
              isIncoming: !rIsOwn,
              text: reply.message || "",
              sentAt: new Date(reply.created_time || Date.now()),
            });
          }
        }
      }
    } catch (err) {
      warning = formatPermissionHint(
        err,
        "Unable to load live comments from Meta API."
      );
    }
  }

  const thread = await inboxThreads.findOne({
    workspaceId: wsId,
    connectionId: connId,
    channelType: "comment",
    externalThreadId: params.externalPostId,
  });

  if (!thread?._id) {
    return { threadId: null, comments: [], warning };
  }

  // Mark thread read when viewed directly in post modal
  if (thread.unreadCount > 0 || !thread.isRead) {
    await inboxThreads.updateOne(
      { _id: thread._id, workspaceId: wsId },
      { $set: { unreadCount: 0, isRead: true, updatedAt: new Date() } }
    );
  }

  const msgs = await inboxMessages
    .find({ workspaceId: wsId, threadId: thread._id })
    .sort({ sentAt: 1 })
    .limit(200)
    .toArray();

  return {
    threadId: thread._id.toHexString(),
    comments: msgs.map(serializeMessage),
    warning,
  };
}

/**
 * Posts a top-level comment on an Instagram/Facebook post OR replies directly
 * to an existing comment from inside the post modal.
 */
export async function createOrReplyPostComment(params: {
  workspaceId: string;
  connectionId: string;
  externalPostId: string;
  text: string;
  replyToCommentId?: string;
  postPreview?: InboxPostPreview;
}): Promise<{ comment: SerializedInboxMessage; threadId: string }> {
  const trimmedText = params.text.trim();
  if (!trimmedText) {
    throw new Error("Comment text cannot be empty.");
  }
  if (!ObjectId.isValid(params.connectionId)) {
    throw new Error("Invalid connection ID.");
  }

  const { socialConnections, inboxMessages } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const connId = new ObjectId(params.connectionId);

  const conn = await socialConnections.findOne({
    _id: connId,
    workspaceId: wsId,
    status: { $ne: "disconnected" },
  });
  if (!conn) {
    throw new Error("Connected account not found in this workspace.");
  }

  const now = new Date();
  let sentExternalId = `local_${Date.now()}`;

  if (conn.platform === "instagram") {
    const host: MetaHost =
      conn.authMethod === "instagram_login" ? "instagram" : "facebook";
    const token = decryptSecret(conn.encryptedAccessToken);
    const endpoint = params.replyToCommentId
      ? `/${params.replyToCommentId}/replies`
      : `/${params.externalPostId}/comments`;

    const res = await metaGraphFetch<{ id?: string }>(endpoint, {
      host,
      method: "POST",
      body: new URLSearchParams({ message: trimmedText }),
      accessToken: token,
    });
    sentExternalId = res.id || sentExternalId;
  } else {
    const { pageToken } = await resolvePageTokenForConnection(conn);
    const targetId = params.replyToCommentId || params.externalPostId;
    const res = await metaGraphFetch<{ id?: string }>(`/${targetId}/comments`, {
      host: "facebook",
      method: "POST",
      body: new URLSearchParams({ message: trimmedText }),
      accessToken: pageToken,
    });
    sentExternalId = res.id || sentExternalId;
  }

  const upserted = await upsertInboxItem({
    workspaceId: wsId,
    connectionId: conn._id!,
    platform: conn.platform,
    channelType: "comment",
    externalThreadId: params.externalPostId,
    externalPostId: params.externalPostId,
    postPreview: params.postPreview,
    participantId: conn.externalAccountId,
    participantName: conn.username ? `@${conn.username}` : conn.accountName,
    participantUsername: conn.username,
    externalMessageId: sentExternalId,
    parentExternalId: params.replyToCommentId || null,
    senderId: conn.externalAccountId,
    senderName: conn.accountName,
    senderUsername: conn.username,
    isIncoming: false,
    text: trimmedText,
    status: "sent",
    sentAt: now,
  });

  const saved = await inboxMessages.findOne({
    workspaceId: wsId,
    threadId: upserted.threadId,
    externalMessageId: sentExternalId,
  });

  if (!saved) {
    throw new Error("Comment posted, but saved record could not be loaded.");
  }

  return {
    comment: serializeMessage(saved),
    threadId: upserted.threadId.toHexString(),
  };
}
