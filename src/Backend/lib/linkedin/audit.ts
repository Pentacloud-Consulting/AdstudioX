import {
  getLinkedInCollections,
  type LinkedInAuditAction,
} from "@/Backend/DB/linkedinModels";
import { safeLog } from "@/Backend/Security/logger";
import { toWorkspaceObjectId } from "./context";

export interface RecordLinkedInAuditParams {
  workspaceId: string;
  userId: string;
  action: LinkedInAuditAction;
  target: string;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Records a non-sensitive LinkedIn audit event (who, what, when, workspace).
 * Never stores tokens, emails, or post/audience content.
 */
export async function recordLinkedInAuditEvent(
  params: RecordLinkedInAuditParams
): Promise<void> {
  try {
    const { linkedinAuditLogs } = await getLinkedInCollections();
    await linkedinAuditLogs.insertOne({
      workspaceId: toWorkspaceObjectId(params.workspaceId),
      userId: params.userId,
      action: params.action,
      target: params.target,
      metadata: params.metadata,
      createdAt: new Date(),
    });
    safeLog("info", `linkedin.audit.${params.action}`, {
      workspaceId: params.workspaceId,
      userId: params.userId,
      target: params.target,
    });
  } catch (err) {
    safeLog("warn", "linkedin.audit.write_failed", {
      workspaceId: params.workspaceId,
      action: params.action,
      message: err instanceof Error ? err.message : "unknown",
    });
  }
}
