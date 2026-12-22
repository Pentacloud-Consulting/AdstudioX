export interface SharedEncryptedPayload {
  iv: string;
  authTag: string;
  ciphertext: string;
  keyVersion: number;
}

export interface SharedAuthOrgContext {
  orgId: string;
  email: string;
  name: string;
}

export type SharedAuditStatus = "success" | "failed";

export interface SharedAuditLogRecord<TAction extends string = string> {
  id: string;
  orgId: string;
  action: TAction;
  status: SharedAuditStatus;
  message: string;
  latencyMs: number | null;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface SharedPaginatedLogs<TAction extends string = string> {
  logs: SharedAuditLogRecord<TAction>[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
