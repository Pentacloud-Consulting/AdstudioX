import { listAwsAuditEvents } from "../AWS/services/audit.service";
import { getAwsPublicMetadata } from "../AWS/services/vault.service";
import {
  getGcpPublicMetadata,
  listGcpAuditEvents,
} from "../GCP/models/connector.model";
import {
  getDrivePublicMetadata,
  listDriveAuditEvents,
} from "../Google Drive/models/connector.model";
import { listAuditEvents } from "../MongoDB/services/audit.service";
import { getPublicMetadata as getMongoPublicMetadata } from "../MongoDB/services/vault.service";
import type { SharedAuditLogRecord } from "../shared/types";
import { getRecentRouterAuditSummaries } from "./storage.router";
import type { RouterAuditSummary, StorageProvider } from "./storage.types";

export type StorageSummaryDays = 7 | 30 | 90;

export type DeliveryKind = "draft" | "sentiment" | "report" | "other";

export interface StorageDeliveryItem {
  id: string;
  timestamp: string;
  kind: DeliveryKind;
  count: number;
  provider: string;
  status: "success" | "failed";
  latencyMs: number | null;
  errorCode: string | null;
}

export interface StorageActivityItem {
  id: string;
  timestamp: string;
  action: "connect" | "disconnect" | "verify" | "write" | "export" | "other";
  provider: string;
  status: "success" | "failed";
  latencyMs: number | null;
  errorCode: string | null;
}

export interface StorageSummaryResult {
  connected: boolean;
  provider: StorageProvider | null;
  destinationMasked: string | null;
  mapping: Record<string, string>;
  status: string;
  lastVerifiedAt: string | null;
  lastWriteAt: string | null;
  totals: {
    drafts: number;
    sentiment: number;
    reports: number;
    total: number;
  };
  byDay: Array<{ date: string; count: number }>;
  recent: StorageDeliveryItem[];
  activity: StorageActivityItem[];
}

export interface RawAuditInput {
  id: string;
  action: string;
  status: "success" | "failed";
  latencyMs: number | null;
  createdAt: string;
  provider?: string;
  metadata?: Record<string, string | number | boolean>;
  errorCode?: string | null;
}

function classifyDeliveryKind(
  action: string,
  metadata?: Record<string, string | number | boolean>
): DeliveryKind | null {
  const kindVal = String(metadata?.kind ?? metadata?.payloadKind ?? "").toLowerCase();
  const actionLower = action.toLowerCase();

  if (kindVal === "draft" || actionLower.includes("draft")) return "draft";
  if (kindVal === "sentiment" || actionLower.includes("sentiment")) return "sentiment";
  if (
    kindVal === "report" ||
    actionLower.includes("report") ||
    actionLower.includes("export")
  ) {
    return "report";
  }
  if (actionLower.includes("write")) return "other";
  return null;
}

function classifyActivityAction(
  action: string
): StorageActivityItem["action"] {
  const lower = action.toLowerCase();
  if (lower.includes("disconnect")) return "disconnect";
  if (lower.includes("connect")) return "connect";
  if (lower.includes("verify") || lower.includes("test") || lower.includes("health")) {
    return "verify";
  }
  if (lower.includes("export")) return "export";
  if (lower.includes("write")) return "write";
  return "other";
}

export function maskDestinationValue(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.length <= 6) return "***";
  return `${trimmed.slice(0, 3)}***${trimmed.slice(-3)}`;
}

export function aggregateStorageSummary(params: {
  connected: boolean;
  provider: StorageProvider | null;
  destinationMasked: string | null;
  mapping: Record<string, string>;
  status: string;
  lastVerifiedAt: string | null;
  days: StorageSummaryDays;
  auditEvents: RawAuditInput[];
  now?: Date;
}): StorageSummaryResult {
  const nowDate = params.now ?? new Date();
  const cutoffMs = nowDate.getTime() - params.days * 24 * 60 * 60 * 1000;

  const sorted = [...params.auditEvents]
    .filter((ev) => {
      const ts = Date.parse(ev.createdAt);
      return Number.isFinite(ts) && ts >= cutoffMs;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  let drafts = 0;
  let sentiment = 0;
  let reports = 0;
  let lastWriteAt: string | null = null;

  const dayCounts = new Map<string, number>();
  const recent: StorageDeliveryItem[] = [];
  const activity: StorageActivityItem[] = [];

  for (const ev of sorted) {
    const providerLabel = ev.provider || params.provider || "storage";
    const errorCode =
      ev.errorCode ??
      (typeof ev.metadata?.errorCode === "string"
        ? ev.metadata.errorCode
        : null);

    const activityAction = classifyActivityAction(ev.action);
    if (activity.length < 25) {
      activity.push({
        id: ev.id,
        timestamp: ev.createdAt,
        action: activityAction,
        provider: providerLabel,
        status: ev.status,
        latencyMs: ev.latencyMs,
        errorCode: ev.status === "failed" ? errorCode : null,
      });
    }

    const deliveryKind = classifyDeliveryKind(ev.action, ev.metadata);
    if (!deliveryKind) continue;

    const countVal =
      typeof ev.metadata?.count === "number" && ev.metadata.count > 0
        ? Math.round(ev.metadata.count)
        : 1;

    if (ev.status === "success") {
      if (deliveryKind === "draft") drafts += countVal;
      else if (deliveryKind === "sentiment") sentiment += countVal;
      else if (deliveryKind === "report") reports += countVal;

      if (!lastWriteAt) {
        lastWriteAt = ev.createdAt;
      }

      const dayKey = ev.createdAt.slice(0, 10);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + countVal);
    }

    if (recent.length < 20) {
      recent.push({
        id: ev.id,
        timestamp: ev.createdAt,
        kind: deliveryKind,
        count: countVal,
        provider: providerLabel,
        status: ev.status,
        latencyMs: ev.latencyMs,
        errorCode: ev.status === "failed" ? errorCode : null,
      });
    }
  }

  const byDay = Array.from(dayCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  return {
    connected: params.connected,
    provider: params.provider,
    destinationMasked: params.destinationMasked,
    mapping: params.mapping,
    status: params.status,
    lastVerifiedAt: params.lastVerifiedAt,
    lastWriteAt,
    totals: {
      drafts,
      sentiment,
      reports,
      total: drafts + sentiment + reports,
    },
    byDay,
    recent,
    activity,
  };
}

function mapSharedLogs(
  logs: SharedAuditLogRecord[],
  provider: string
): RawAuditInput[] {
  return logs.map((log) => ({
    id: log.id,
    action: log.action,
    status: log.status,
    latencyMs: log.latencyMs,
    createdAt: log.createdAt,
    provider,
    metadata: log.metadata,
  }));
}

function mapRouterSummaries(summaries: RouterAuditSummary[]): RawAuditInput[] {
  return summaries.map((item, idx) => ({
    id: `${item.provider}-${item.kind}-${item.timestamp}-${idx}`,
    action: `BYOS Write (${item.kind})`,
    status: item.status,
    latencyMs: item.latencyMs,
    createdAt: item.timestamp,
    provider: item.provider,
    metadata: { kind: item.kind, count: item.count || 1 },
    errorCode: item.errorCode ?? null,
  }));
}

export async function getWorkspaceStorageSummary(params: {
  workspaceId: string;
  orgId: string;
  days?: StorageSummaryDays;
}): Promise<StorageSummaryResult> {
  const days: StorageSummaryDays = params.days ?? 30;
  const orgKey = params.orgId || params.workspaceId;

  const [mongoMeta, awsMeta, gcpMeta, driveMeta] = await Promise.all([
    getMongoPublicMetadata(orgKey).catch(() => null),
    getAwsPublicMetadata(orgKey).catch(() => null),
    getGcpPublicMetadata(orgKey).catch(() => null),
    getDrivePublicMetadata(orgKey).catch(() => null),
  ]);

  let connected = false;
  let provider: StorageProvider | null = null;
  let destinationMasked: string | null = null;
  let mapping: Record<string, string> = {};
  let status = "not_connected";
  let lastVerifiedAt: string | null = null;

  const isActiveStatus = (s: string | undefined) =>
    s === "connected" || s === "verified" || s === "healthy";

  if (mongoMeta && isActiveStatus(mongoMeta.status)) {
    connected = true;
    provider = "mongodb";
    destinationMasked = `${mongoMeta.maskedHost || "mongodb+srv://***"} / ${
      mongoMeta.dbName || "byos_db"
    }`;
    mapping = {
      drafts: mongoMeta.collectionMapping?.postDrafts || "adstudiox_drafts",
      sentiment:
        mongoMeta.collectionMapping?.sentimentScores || "adstudiox_sentiment",
      reports: mongoMeta.collectionMapping?.reports || "adstudiox_reports",
    };
    status = mongoMeta.status;
    lastVerifiedAt = mongoMeta.lastTestedAt ?? null;
  } else if (awsMeta && isActiveStatus(awsMeta.status)) {
    connected = true;
    provider = awsMeta.storageType === "dynamodb" ? "dynamodb" : "s3";
    destinationMasked = awsMeta.maskedBucket
      ? `s3://${awsMeta.maskedBucket} (${awsMeta.region})`
      : maskDestinationValue(awsMeta.tableName);
    mapping = {
      drafts: awsMeta.pathMapping?.draftsPrefix || "drafts/",
      sentiment: awsMeta.pathMapping?.sentimentPrefix || "sentiment/",
      reports: awsMeta.pathMapping?.reportsPrefix || "reports/",
    };
    status = awsMeta.status;
    lastVerifiedAt = awsMeta.lastTestedAt ?? null;
  } else if (gcpMeta && isActiveStatus(gcpMeta.status)) {
    connected = true;
    provider = gcpMeta.storageType === "firestore" ? "firestore" : "gcs";
    destinationMasked = gcpMeta.maskedBucket
      ? `gs://${gcpMeta.maskedBucket}`
      : `firestore://${gcpMeta.maskedProject || "***"}`;
    mapping = {
      drafts: gcpMeta.pathMapping?.draftsPrefix || "drafts/",
      sentiment: gcpMeta.pathMapping?.sentimentPrefix || "sentiment/",
      reports: gcpMeta.pathMapping?.reportsPrefix || "reports/",
    };
    status = gcpMeta.status;
    lastVerifiedAt = gcpMeta.lastTestedAt ?? null;
  } else if (driveMeta && isActiveStatus(driveMeta.status)) {
    connected = true;
    provider = "drive";
    destinationMasked = `Drive: ${driveMeta.rootFolderName || "AdstudioX"} (${
      driveMeta.maskedEmail || "connected"
    })`;
    mapping = {
      drafts: driveMeta.pathMapping?.draftsFolder || "Drafts",
      sentiment: driveMeta.pathMapping?.sentimentFolder || "Sentiment",
      reports: driveMeta.pathMapping?.reportsFolder || "Reports",
    };
    status = driveMeta.status;
    lastVerifiedAt = driveMeta.lastTestedAt ?? null;
  }

  const [mongoLogs, awsLogs, gcpLogs, driveLogs] = await Promise.all([
    listAuditEvents(orgKey, 1, 100).catch(() => ({ logs: [] })),
    listAwsAuditEvents(orgKey, 1, 100).catch(() => ({ logs: [] })),
    listGcpAuditEvents(orgKey, 1, 100).catch(() => ({ logs: [] })),
    listDriveAuditEvents(orgKey, 1, 100).catch(() => ({ logs: [] })),
  ]);

  const routerEvents = mapRouterSummaries([
    ...getRecentRouterAuditSummaries(params.workspaceId),
    ...(orgKey !== params.workspaceId
      ? getRecentRouterAuditSummaries(orgKey)
      : []),
  ]);

  const combinedEvents: RawAuditInput[] = [
    ...routerEvents,
    ...mapSharedLogs(mongoLogs.logs, "mongodb"),
    ...mapSharedLogs(awsLogs.logs, awsMeta?.storageType || "s3"),
    ...mapSharedLogs(gcpLogs.logs, gcpMeta?.storageType || "gcs"),
    ...mapSharedLogs(driveLogs.logs, "drive"),
  ];

  // Dedupe by id
  const seen = new Set<string>();
  const uniqueEvents = combinedEvents.filter((ev) => {
    if (seen.has(ev.id)) return false;
    seen.add(ev.id);
    return true;
  });

  return aggregateStorageSummary({
    connected,
    provider,
    destinationMasked,
    mapping,
    status,
    lastVerifiedAt,
    days,
    auditEvents: uniqueEvents,
  });
}

