import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";

export type InboxThreadStatus = "open" | "pending" | "resolved";

export interface InboxSavedReply {
  id: string;
  workspaceId: string;
  title: string;
  shortcut: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredSavedReply extends Omit<InboxSavedReply, "id"> {
  _id?: ObjectId;
  id: string;
}

const SAVED_REPLIES_COLLECTION = "inbox_saved_replies";

export async function updateInboxThreadMeta(params: {
  workspaceId: string;
  threadId: string;
  status?: InboxThreadStatus;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  tags?: string[];
}): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  if (!ObjectId.isValid(params.workspaceId) || !ObjectId.isValid(params.threadId)) {
    return false;
  }

  const { inboxThreads } = await getCollections();
  const setFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (params.status !== undefined) {
    setFields.status = params.status;
  }
  if (params.assignedToUserId !== undefined) {
    setFields.assignedToUserId = params.assignedToUserId || null;
    setFields.assignedToName = params.assignedToName || null;
  }
  if (params.tags !== undefined) {
    const cleaned = Array.from(
      new Set(params.tags.map((t) => t.trim()).filter(Boolean))
    ).slice(0, 12);
    setFields.tags = cleaned;
  }

  const res = await inboxThreads.updateOne(
    {
      _id: new ObjectId(params.threadId),
      workspaceId: new ObjectId(params.workspaceId),
    },
    { $set: setFields }
  );
  return res.matchedCount > 0;
}

export async function listSavedReplies(
  workspaceId: string
): Promise<InboxSavedReply[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  return db
    .collection<StoredSavedReply>(SAVED_REPLIES_COLLECTION)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();
}

export async function createSavedReply(
  workspaceId: string,
  input: { title: string; shortcut?: string; body: string }
): Promise<InboxSavedReply> {
  const db = await getPlatformDb();
  const now = new Date().toISOString();
  const record: InboxSavedReply = {
    id: crypto.randomUUID(),
    workspaceId,
    title: input.title.trim(),
    shortcut: (input.shortcut || input.title)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .slice(0, 32),
    body: input.body.trim(),
    createdAt: now,
    updatedAt: now,
  };

  await db
    .collection<StoredSavedReply>(SAVED_REPLIES_COLLECTION)
    .insertOne({ ...record });

  return record;
}

export async function deleteSavedReply(
  workspaceId: string,
  id: string
): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  const db = await getPlatformDb();
  const res = await db
    .collection<StoredSavedReply>(SAVED_REPLIES_COLLECTION)
    .deleteOne({ workspaceId, id });
  return res.deletedCount > 0;
}

