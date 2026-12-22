import crypto from "crypto";
import { CONTROL_PLANE_COLLECTIONS, LOCAL_VAULT_FILE_PATH } from "../config/constants";
import type {
  AuditAction,
  AuditLogEntry,
  AuditStatus,
  PaginatedLogsResult,
} from "../types/mongodb.types";
import { maskSecretsInText } from "../utils/errors";
import {
  insertSharedAuditLog,
  querySharedAuditLogs,
} from "../../shared/controlPlane.store";

const createEmptyVault = () => ({ connectors: {}, auditLogs: [] });

export async function recordAuditEvent(params: {
  orgId: string;
  action: AuditAction;
  status: AuditStatus;
  message: string;
  latencyMs?: number | null;
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  const entry: AuditLogEntry = {
    id: crypto.randomUUID(),
    orgId: params.orgId,
    action: params.action,
    status: params.status,
    message: maskSecretsInText(params.message),
    latencyMs: params.latencyMs ?? null,
    metadata: params.metadata,
    createdAt: new Date().toISOString(),
  };

  await insertSharedAuditLog({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore: createEmptyVault,
    entry,
  });
}

export async function listAuditEvents(
  orgId: string,
  page: number,
  limit: number
): Promise<PaginatedLogsResult> {
  return querySharedAuditLogs<AuditAction, { auditLogs: AuditLogEntry[] }>({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore: createEmptyVault,
    orgId,
    page,
    limit,
  });
}
