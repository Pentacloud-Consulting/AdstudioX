import { ObjectId } from "mongodb";
import {
  requireWorkspaceSession,
  type AuthenticatedWorkspaceContext,
} from "@/Backend/Auth/workspaceSession";
import { DatabaseConfigurationError } from "@/Backend/DB/mongodb";

export interface LinkedInContext {
  ctx: AuthenticatedWorkspaceContext;
  workspaceId: string;
  workspaceObjectId: ObjectId;
}

/**
 * Converts a hex workspace ID into a MongoDB ObjectId, throwing 503 if the
 * workspace is not backed by a valid MongoDB ObjectId.
 */
export function toWorkspaceObjectId(workspaceId: string): ObjectId {
  if (!ObjectId.isValid(workspaceId)) {
    throw new DatabaseConfigurationError(
      "Database must be configured for workspace-scoped LinkedIn operations."
    );
  }
  return new ObjectId(workspaceId);
}

/**
 * Resolves the authenticated multi-workspace session context for LinkedIn routes.
 */
export async function requireLinkedInContext(): Promise<LinkedInContext> {
  const ctx = await requireWorkspaceSession();
  return {
    ctx,
    workspaceId: ctx.workspaceId,
    workspaceObjectId: toWorkspaceObjectId(ctx.workspaceId),
  };
}
