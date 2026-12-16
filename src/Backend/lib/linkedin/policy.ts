import {
  ForbiddenError,
  type AuthenticatedWorkspaceContext,
} from "@/Backend/Auth/workspaceSession";
import type { WorkspaceRole } from "@/Backend/DB/models";

export type LinkedInAction =
  | "connect"
  | "disconnect"
  | "publish"
  | "comment"
  | "view_analytics"
  | "manage_audiences";

/**
 * Central role policy table for LinkedIn workspace actions.
 * Edit this single mapping to adjust permissions across all LinkedIn routes and UI flags.
 */
export const LINKEDIN_ROLE_POLICY: Record<
  LinkedInAction,
  readonly WorkspaceRole[]
> = {
  connect: ["owner", "admin"],
  disconnect: ["owner", "admin"],
  publish: ["owner", "admin", "editor"],
  comment: ["owner", "admin", "editor"],
  view_analytics: ["owner", "admin", "editor"],
  manage_audiences: ["owner", "admin"],
};

export interface LinkedInPermissions {
  canConnect: boolean;
  canDisconnect: boolean;
  canPublish: boolean;
  canComment: boolean;
  canViewAnalytics: boolean;
  canManageAudiences: boolean;
}

export function canPerformLinkedInAction(
  role: WorkspaceRole,
  action: LinkedInAction
): boolean {
  return LINKEDIN_ROLE_POLICY[action].includes(role);
}

/**
 * Enforces workspace role permissions for a LinkedIn action, throwing ForbiddenError (403).
 */
export function assertCan(
  ctx: Pick<AuthenticatedWorkspaceContext, "role">,
  action: LinkedInAction
): void {
  if (!canPerformLinkedInAction(ctx.role, action)) {
    throw new ForbiddenError(
      "You do not have permission to perform this action in this workspace."
    );
  }
}

export function getLinkedInPermissions(
  role: WorkspaceRole
): LinkedInPermissions {
  return {
    canConnect: canPerformLinkedInAction(role, "connect"),
    canDisconnect: canPerformLinkedInAction(role, "disconnect"),
    canPublish: canPerformLinkedInAction(role, "publish"),
    canComment: canPerformLinkedInAction(role, "comment"),
    canViewAnalytics: canPerformLinkedInAction(role, "view_analytics"),
    canManageAudiences: canPerformLinkedInAction(role, "manage_audiences"),
  };
}
