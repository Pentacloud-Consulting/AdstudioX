import crypto from "crypto";
import { ObjectId } from "mongodb";
import {
  ForbiddenError,
  type AuthenticatedWorkspaceContext,
} from "@/Backend/Auth/workspaceSession";
import { getCollections, type WorkspaceRole } from "@/Backend/DB/models";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";

export type PostApprovalStatus =
  | "pending_approval"
  | "approved"
  | "changes_requested";

export interface PostApprovalRecord {
  id: string;
  workspaceId: string;
  targetType: "scheduled_post" | "draft";
  targetId: string;
  title: string;
  contentPreview: string;
  channel: "facebook" | "instagram" | "linkedin" | "multi";
  scheduledFor?: string | null;
  status: PostApprovalStatus;
  submittedByUserId: string;
  submittedByName: string;
  submittedByEmail: string;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceTeamMember {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
}

interface StoredPostApproval extends Omit<PostApprovalRecord, "id"> {
  _id?: ObjectId;
  id: string;
}

const COLLECTION_NAME = "post_approvals";

export function canReviewPostApprovals(role: WorkspaceRole): boolean {
  return role === "owner" || role === "admin";
}

export async function listWorkspaceTeamMembers(
  workspaceId: string
): Promise<WorkspaceTeamMember[]> {
  if (!isPlatformMongoConfigured() || !ObjectId.isValid(workspaceId)) {
    return [];
  }
  const { workspaceMembers, users } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const memberships = await workspaceMembers.find({ workspaceId: wsId }).toArray();
  if (memberships.length === 0) return [];

  const userIds = memberships.map((m) => m.userId);
  const userDocs = await users
    .find({ _id: { $in: userIds } }, { projection: { name: 1, email: 1 } })
    .toArray();
  const userMap = new Map(userDocs.map((u) => [u._id!.toHexString(), u]));

  return memberships.map((m) => {
    const u = userMap.get(m.userId.toHexString());
    return {
      userId: m.userId.toHexString(),
      name: u?.name || "Team Member",
      email: u?.email || "",
      role: m.role,
    };
  });
}

export async function listPostApprovals(
  workspaceId: string
): Promise<PostApprovalRecord[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  return db
    .collection<StoredPostApproval>(COLLECTION_NAME)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray();
}

export async function submitPostForApproval(
  ctx: AuthenticatedWorkspaceContext,
  input: {
    targetType: "scheduled_post" | "draft";
    targetId: string;
    title: string;
    contentPreview: string;
    channel: "facebook" | "instagram" | "linkedin" | "multi";
    scheduledFor?: string | null;
  }
): Promise<PostApprovalRecord> {
  const db = await getPlatformDb();
  const now = new Date().toISOString();
  const record: PostApprovalRecord = {
    id: crypto.randomUUID(),
    workspaceId: ctx.workspaceId,
    targetType: input.targetType,
    targetId: input.targetId,
    title: input.title.trim() || "Untitled Post",
    contentPreview: input.contentPreview.trim().slice(0, 240),
    channel: input.channel,
    scheduledFor: input.scheduledFor ?? null,
    status: "pending_approval",
    submittedByUserId: ctx.userId,
    submittedByName: ctx.name,
    submittedByEmail: ctx.email,
    reviewedByUserId: null,
    reviewedByName: null,
    reviewNote: null,
    createdAt: now,
    updatedAt: now,
  };

  await db
    .collection<StoredPostApproval>(COLLECTION_NAME)
    .insertOne({ ...record });

  return record;
}

export async function reviewPostApproval(
  ctx: AuthenticatedWorkspaceContext,
  input: {
    id: string;
    decision: "approved" | "changes_requested";
    reviewNote?: string | null;
  }
): Promise<PostApprovalRecord | null> {
  if (!canReviewPostApprovals(ctx.role)) {
    throw new ForbiddenError(
      "Only workspace owners and admins can approve or request changes on posts."
    );
  }

  if (!isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  const now = new Date().toISOString();

  const updated = await db
    .collection<StoredPostApproval>(COLLECTION_NAME)
    .findOneAndUpdate(
      { workspaceId: ctx.workspaceId, id: input.id },
      {
        $set: {
          status: input.decision,
          reviewedByUserId: ctx.userId,
          reviewedByName: ctx.name,
          reviewNote: input.reviewNote?.trim() || null,
          updatedAt: now,
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );

  return updated ?? null;
}

