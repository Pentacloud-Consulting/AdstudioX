import crypto from "crypto";
import type { ObjectId } from "mongodb";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import type { AnalyticsDays } from "@/Backend/LinkedIn/analytics";
import type { UnifiedReportingSummary } from "./unified-reporting.service";

export type ReportFrequency = "daily" | "weekly" | "monthly";
export type ReportFormat = "csv" | "pdf";

export interface ScheduledReportConfig {
  id: string;
  workspaceId: string;
  name: string;
  frequency: ReportFrequency;
  format: ReportFormat;
  days: AnalyticsDays;
  recipients: string[];
  nextRunAt: string;
  lastSentAt: string | null;
  createdAt: string;
}

interface StoredScheduledReport extends Omit<ScheduledReportConfig, "id"> {
  _id?: ObjectId;
  id: string;
}

const COLLECTION_NAME = "scheduled_reports";

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCrossChannelReportCsv(
  summary: UnifiedReportingSummary
): string {
  const lines: string[] = [];
  lines.push("AdStudioX Cross-Channel Report");
  lines.push(`Window,Last ${summary.days} Days`);
  lines.push(`Generated At,${csvCell(summary.generatedAt)}`);
  lines.push("");

  lines.push(
    "Channel,Connected,Accounts,Impressions/Views,Reach,Engagement,Clicks,Followers,Spend,Currency"
  );
  const channelOrder = ["facebook", "instagram", "linkedin"] as const;
  for (const ch of channelOrder) {
    const row = summary.channels[ch];
    lines.push(
      [
        ch.toUpperCase(),
        row.connected ? "Yes" : "No",
        row.accountCount,
        row.impressionsOrViews,
        row.reach,
        row.engagement,
        row.clicks,
        row.followers,
        row.spend,
        row.currency ?? "",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  lines.push(
    [
      "TOTAL",
      "",
      "",
      summary.totals.impressionsOrViews,
      summary.totals.reach,
      summary.totals.engagement,
      summary.totals.clicks,
      summary.totals.followers,
      summary.totals.spend,
      summary.totals.currency ?? "",
    ]
      .map(csvCell)
      .join(",")
  );

  if (summary.linkedInDaily.length > 0) {
    lines.push("");
    lines.push("LinkedIn Daily Breakdown");
    lines.push("Date,Impressions,Clicks,Spend");
    for (const d of summary.linkedInDaily) {
      lines.push([d.date, d.impressions, d.clicks, d.spend].map(csvCell).join(","));
    }
  }

  return lines.join("\n");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildCrossChannelReportHtml(
  summary: UnifiedReportingSummary
): string {
  const rows = (["facebook", "instagram", "linkedin"] as const)
    .map((ch) => {
      const c = summary.channels[ch];
      return `<tr>
        <td>${escapeHtml(ch.toUpperCase())}</td>
        <td>${c.connected ? "Connected" : "Not Connected"}</td>
        <td>${c.impressionsOrViews.toLocaleString()}</td>
        <td>${c.reach.toLocaleString()}</td>
        <td>${c.engagement.toLocaleString()}</td>
        <td>${c.clicks.toLocaleString()}</td>
        <td>${c.spend.toLocaleString()} ${escapeHtml(c.currency ?? "")}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AdStudioX Cross-Channel Report (${summary.days}d)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #141210; padding: 32px; max-width: 900px; margin: 0 auto; }
    h1 { color: #EA580C; margin-bottom: 4px; }
    .meta { color: #78716C; font-size: 13px; margin-bottom: 24px; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #FED7AA; background: #FFFBF7; border-radius: 12px; padding: 12px; }
    .card-label { font-size: 11px; color: #78716C; text-transform: uppercase; }
    .card-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #F5E6D8; padding: 10px 8px; text-align: left; }
    th { background: #FFF9F4; color: #78716C; font-size: 11px; text-transform: uppercase; }
  </style>
</head>
<body>
  <h1>AdStudioX Cross-Channel Report</h1>
  <div class="meta">Last ${summary.days} Days · Generated ${escapeHtml(summary.generatedAt)}</div>
  <div class="cards">
    <div class="card"><div class="card-label">Impressions / Views</div><div class="card-val">${summary.totals.impressionsOrViews.toLocaleString()}</div></div>
    <div class="card"><div class="card-label">Reach</div><div class="card-val">${summary.totals.reach.toLocaleString()}</div></div>
    <div class="card"><div class="card-label">Engagement</div><div class="card-val">${summary.totals.engagement.toLocaleString()}</div></div>
    <div class="card"><div class="card-label">Clicks</div><div class="card-val">${summary.totals.clicks.toLocaleString()}</div></div>
  </div>
  <table>
    <thead>
      <tr><th>Channel</th><th>Status</th><th>Impressions</th><th>Reach</th><th>Engagement</th><th>Clicks</th><th>Spend</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}

function computeNextRunIso(frequency: ReportFrequency): string {
  const daysAhead = frequency === "daily" ? 1 : frequency === "weekly" ? 7 : 30;
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

export async function listScheduledReports(
  workspaceId: string
): Promise<ScheduledReportConfig[]> {
  if (!isPlatformMongoConfigured()) return [];
  const db = await getPlatformDb();
  return db
    .collection<StoredScheduledReport>(COLLECTION_NAME)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(25)
    .toArray();
}

export async function createScheduledReport(
  workspaceId: string,
  input: {
    name: string;
    frequency: ReportFrequency;
    format: ReportFormat;
    days: AnalyticsDays;
    recipients: string[];
  }
): Promise<ScheduledReportConfig> {
  const db = await getPlatformDb();
  const now = new Date().toISOString();
  const record: ScheduledReportConfig = {
    id: crypto.randomUUID(),
    workspaceId,
    name: input.name.trim() || "Cross-Channel Report",
    frequency: input.frequency,
    format: input.format,
    days: input.days,
    recipients: input.recipients.map((r) => r.trim().toLowerCase()).filter(Boolean),
    nextRunAt: computeNextRunIso(input.frequency),
    lastSentAt: null,
    createdAt: now,
  };

  await db
    .collection<StoredScheduledReport>(COLLECTION_NAME)
    .insertOne({ ...record });

  return record;
}

export async function deleteScheduledReport(
  workspaceId: string,
  id: string
): Promise<boolean> {
  if (!isPlatformMongoConfigured()) return false;
  const db = await getPlatformDb();
  const res = await db
    .collection<StoredScheduledReport>(COLLECTION_NAME)
    .deleteOne({ workspaceId, id });
  return res.deletedCount > 0;
}

