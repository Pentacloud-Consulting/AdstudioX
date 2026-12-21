import crypto from "crypto";
import { ObjectId } from "mongodb";
import type { SocialConnectionDoc, SocialPlatform } from "@/Backend/DB/models";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import { metaGraphFetch, type MetaHost } from "@/Backend/Meta/graphClient";
import { createOrReplyPostComment } from "@/Backend/Meta/inbox";
import { decryptSecret } from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";

export type AutomationPlatform = "all" | "facebook" | "instagram";
export type KeywordMatchType = "contains" | "exact" | "any";

export interface MetaAutomationRule {
  id: string;
  workspaceId: string;
  name: string;
  platform: AutomationPlatform;
  keywordMatchType: KeywordMatchType;
  keywords: string[];
  replyCommentText: string | null;
  sendDmText: string | null;
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredMetaAutomationRule extends Omit<MetaAutomationRule, "id"> {
  _id?: ObjectId;
  id: string;
}

const COLLECTION_NAME = "meta_automation_rules";

export function matchAutomationRule(
  rule: Pick<MetaAutomationRule, "keywordMatchType" | "keywords" | "enabled">,
  commentText: string
): boolean {
  if (!rule.enabled) return false;
  if (rule.keywordMatchType === "any") return true;
  const normalized = commentText.trim().toLowerCase();
  if (!normalized || rule.keywords.length === 0) return false;

  if (rule.keywordMatchType === "exact") {
    return rule.keywords.some((kw) => normalized === kw.trim().toLowerCase());
  }
  return rule.keywords.some((kw) => {
    const clean = kw.trim().toLowerCase();
    return Boolean(clean) && normalized.includes(clean);
  });
}

export async function listMetaAutomationRules(
  workspaceId: string
): Promise<MetaAutomationRule[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  return db
    .collection<StoredMetaAutomationRule>(COLLECTION_NAME)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
}

export async function createMetaAutomationRule(
  workspaceId: string,
  input: {
    name: string;
    platform: AutomationPlatform;
    keywordMatchType: KeywordMatchType;
    keywords: string[];
    replyCommentText?: string | null;
    sendDmText?: string | null;
    enabled?: boolean;
  }
): Promise<MetaAutomationRule> {
  const db = await getPlatformDb();
  const now = new Date().toISOString();
  const cleanedKeywords = input.keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 25);

  const rule: MetaAutomationRule = {
    id: crypto.randomUUID(),
    workspaceId,
    name: input.name.trim() || "Comment Automation Rule",
    platform: input.platform,
    keywordMatchType: input.keywordMatchType,
    keywords: cleanedKeywords,
    replyCommentText: input.replyCommentText?.trim() || null,
    sendDmText: input.sendDmText?.trim() || null,
    enabled: input.enabled ?? true,
    triggerCount: 0,
    lastTriggeredAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db
    .collection<StoredMetaAutomationRule>(COLLECTION_NAME)
    .insertOne({ ...rule });

  return rule;
}

export async function updateMetaAutomationRule(
  workspaceId: string,
  ruleId: string,
  patch: Partial<
    Pick<
      MetaAutomationRule,
      | "name"
      | "platform"
      | "keywordMatchType"
      | "keywords"
      | "replyCommentText"
      | "sendDmText"
      | "enabled"
    >
  >
): Promise<MetaAutomationRule | null> {
  if (!isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  const setFields: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (patch.name !== undefined) setFields.name = patch.name.trim();
  if (patch.platform !== undefined) setFields.platform = patch.platform;
  if (patch.keywordMatchType !== undefined) {
    setFields.keywordMatchType = patch.keywordMatchType;
  }
  if (patch.keywords !== undefined) {
    setFields.keywords = patch.keywords.map((k) => k.trim()).filter(Boolean);
  }
  if (patch.replyCommentText !== undefined) {
    setFields.replyCommentText = patch.replyCommentText?.trim() || null;
  }
  if (patch.sendDmText !== undefined) {
    setFields.sendDmText = patch.sendDmText?.trim() || null;
  }
  if (patch.enabled !== undefined) setFields.enabled = Boolean(patch.enabled);

  const updated = await db
    .collection<StoredMetaAutomationRule>(COLLECTION_NAME)
    .findOneAndUpdate(
      { workspaceId, id: ruleId },
      { $set: setFields },
      { returnDocument: "after", projection: { _id: 0 } }
    );
  return updated ?? null;
}

export async function deleteMetaAutomationRule(
  workspaceId: string,
  ruleId: string
): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  const db = await getPlatformDb();
  const res = await db
    .collection<StoredMetaAutomationRule>(COLLECTION_NAME)
    .deleteOne({ workspaceId, id: ruleId });
  return res.deletedCount > 0;
}

export async function sendCommentPrivateReplyDm(params: {
  connection: SocialConnectionDoc;
  commentId: string;
  message: string;
}): Promise<void> {
  const token = decryptSecret(params.connection.encryptedAccessToken);
  const host: MetaHost =
    params.connection.platform === "instagram" &&
    params.connection.authMethod === "instagram_login"
      ? "instagram"
      : "facebook";

  const targetAccountId =
    params.connection.platform === "facebook"
      ? params.connection.externalAccountId
      : params.connection.authMethod === "instagram_login"
        ? params.connection.externalAccountId
        : params.connection.linkedPageId || params.connection.externalAccountId;

  await metaGraphFetch(`/${encodeURIComponent(targetAccountId)}/messages`, {
    host,
    method: "POST",
    accessToken: token,
    body: {
      recipient: { comment_id: params.commentId },
      message: { text: params.message },
    },
  });
}

export async function processIncomingCommentAutomation(params: {
  workspaceId: string;
  connection: SocialConnectionDoc;
  platform: SocialPlatform;
  externalPostId: string;
  commentId: string;
  commentText: string;
}): Promise<{ matchedRules: number }> {
  if (
    params.platform !== "facebook" &&
    params.platform !== "instagram"
  ) {
    return { matchedRules: 0 };
  }

  const rules = await listMetaAutomationRules(params.workspaceId);
  const matched = rules.filter(
    (r) =>
      (r.platform === "all" || r.platform === params.platform) &&
      matchAutomationRule(r, params.commentText)
  );

  if (matched.length === 0) {
    return { matchedRules: 0 };
  }

  const rule = matched[0];
  const connectionId = params.connection._id?.toHexString();
  if (!connectionId) return { matchedRules: 0 };

  if (rule.replyCommentText) {
    await createOrReplyPostComment({
      workspaceId: params.workspaceId,
      connectionId,
      externalPostId: params.externalPostId,
      text: rule.replyCommentText,
      replyToCommentId: params.commentId,
    }).catch((err) => {
      safeLog("warn", "meta.automation.comment_reply_failed", {
        workspaceId: params.workspaceId,
        ruleId: rule.id,
        error: err instanceof Error ? err.message : "unknown",
      });
    });
  }

  if (rule.sendDmText) {
    await sendCommentPrivateReplyDm({
      connection: params.connection,
      commentId: params.commentId,
      message: rule.sendDmText,
    }).catch((err) => {
      safeLog("warn", "meta.automation.comment_dm_failed", {
        workspaceId: params.workspaceId,
        ruleId: rule.id,
        error: err instanceof Error ? err.message : "unknown",
      });
    });
  }

  if (isPlatformMongoConfigured()) {
    const db = await getPlatformDb();
    await db
      .collection<StoredMetaAutomationRule>(COLLECTION_NAME)
      .updateOne(
        { workspaceId: params.workspaceId, id: rule.id },
        {
          $inc: { triggerCount: 1 },
          $set: { lastTriggeredAt: new Date().toISOString() },
        }
      )
      .catch(() => {});
  }

  return { matchedRules: 1 };
}

