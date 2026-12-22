import crypto from "crypto";
import { CONTROL_PLANE_COLLECTIONS, LOCAL_VAULT_FILE_PATH } from "../config/constants";
import type {
  AwsAuditAction,
  AwsAuditLogEntry,
  AwsAuditStatus,
  AwsPaginatedLogsResult,
} from "../types/aws.types";
import { maskAwsSecretsInText } from "../utils/errors";
import {
  insertSharedAuditLog,
  querySharedAuditLogs,
} from "../../shared/controlPlane.store";

const createEmptyVault = () => ({
  connectors: {},
  externalIds: {},
  auditLogs: [],
});

export async function recordAwsAuditEvent(params: {
  orgId: string;
  action: AwsAuditAction;
  status: AwsAuditStatus;
  message: string;
  latencyMs?: number | null;
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  const entry: AwsAuditLogEntry = {
    id: crypto.randomUUID(),
    orgId: params.orgId,
    action: params.action,
    status: params.status,
    message: maskAwsSecretsInText(params.message),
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

export async function listAwsAuditEvents(
  orgId: string,
  page: number,
  limit: number
): Promise<AwsPaginatedLogsResult> {
  return querySharedAuditLogs<AwsAuditAction, { auditLogs: AwsAuditLogEntry[] }>({
    collectionName: CONTROL_PLANE_COLLECTIONS.auditLogs,
    localFilePath: LOCAL_VAULT_FILE_PATH,
    createEmptyStore: createEmptyVault,
    orgId,
    page,
    limit,
  });
}
