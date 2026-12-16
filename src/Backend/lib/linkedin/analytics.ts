import { decryptSecret } from "@/Backend/Security/crypto";
import { toSponsoredAccountUrn } from "./audiences";
import { linkedInStore, type LinkedInStore } from "./store";

export const LINKEDIN_AD_ANALYTICS_URL =
  "https://api.linkedin.com/rest/adAnalytics";

export const ALLOWED_ANALYTICS_DAYS = [7, 30, 90] as const;
export type AnalyticsDays = (typeof ALLOWED_ANALYTICS_DAYS)[number];

export type AnalyticsErrorCode =
  | "no_connection"
  | "missing_scope"
  | "ad_account_not_found"
  | "linkedin_rejected"
  | "rate_limited"
  | "invalid_request";

export class LinkedInAnalyticsError extends Error {
  readonly status: number;
  readonly code: AnalyticsErrorCode;

  constructor(status: number, code: AnalyticsErrorCode, message: string) {
    super(message);
    this.name = "LinkedInAnalyticsError";
    this.status = status;
    this.code = code;
  }
}

export interface AnalyticsDateParts {
  year: number;
  month: number;
  day: number;
}

export interface GetAdAccountAnalyticsParams {
  startDate: Date;
  endDate: Date;
  granularity?: "DAILY" | "ALL";
  currency?: string | null;
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface DailyAnalyticsPoint {
  date: string;
  impressions: number;
  clicks: number;
  spend: number;
}

export interface AdAccountAnalyticsReport {
  totals: {
    impressions: number;
    clicks: number;
    spend: number;
    currency: string | null;
  };
  daily: DailyAnalyticsPoint[];
}

interface RawAnalyticsElement {
  impressions?: number | string;
  clicks?: number | string;
  costInLocalCurrency?: number | string;
  dateRange?: {
    start?: {
      year?: number;
      month?: number;
      day?: number;
    };
  };
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function toUtcDateParts(date: Date): AnalyticsDateParts {
  // TODO: LinkedIn evaluates reporting dateRange in the ad account's timezone;
  // we currently compute UTC calendar dates.
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function formatDateRangeParam(start: Date, end: Date): string {
  const s = toUtcDateParts(start);
  const e = toUtcDateParts(end);
  return `(start:(year:${s.year},month:${s.month},day:${s.day}),end:(year:${e.year},month:${e.month},day:${e.day}))`;
}

function toSafeNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function roundSpend(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatElementDate(el: RawAnalyticsElement): string {
  const start = el.dateRange?.start;
  if (
    start &&
    typeof start.year === "number" &&
    typeof start.month === "number" &&
    typeof start.day === "number"
  ) {
    const mm = String(start.month).padStart(2, "0");
    const dd = String(start.day).padStart(2, "0");
    return `${start.year}-${mm}-${dd}`;
  }
  return "Unknown";
}

async function extractSafeLinkedInError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(text) as {
      message?: string;
      error_description?: string;
      error?: string;
      code?: string;
    };
    return (
      parsed.message ||
      parsed.error_description ||
      parsed.error ||
      parsed.code ||
      `HTTP ${res.status}`
    );
  } catch {
    return text.slice(0, 140);
  }
}

/**
 * Fetches read-only account-level analytics from LinkedIn /rest/adAnalytics.
 * Never logs tokens or secrets.
 */
export async function getAdAccountAnalytics(
  accessToken: string,
  adAccountId: string | number,
  params: GetAdAccountAnalyticsParams,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || ""
): Promise<AdAccountAnalyticsReport> {
  if (!apiVersion || !/^\d{6}$/.test(apiVersion)) {
    throw new LinkedInAnalyticsError(
      500,
      "invalid_request",
      "Missing or invalid LINKEDIN_API_VERSION (expected YYYYMM format)."
    );
  }

  let accountUrn: string;
  try {
    accountUrn = toSponsoredAccountUrn(adAccountId);
  } catch (err) {
    throw new LinkedInAnalyticsError(
      400,
      "invalid_request",
      err instanceof Error ? err.message : "Invalid adAccountId."
    );
  }

  const granularity = params.granularity ?? "DAILY";
  const maxRetries = params.maxRetries ?? 2;
  const baseDelayMs = params.baseDelayMs ?? 500;
  const sleep = params.sleep ?? defaultSleep;

  const encodedUrn = encodeURIComponent(accountUrn);
  const dateRangeParam = formatDateRangeParam(params.startDate, params.endDate);
  const url =
    `${LINKEDIN_AD_ANALYTICS_URL}?q=analytics` +
    `&pivot=ACCOUNT` +
    `&timeGranularity=${granularity}` +
    `&accounts=List(${encodedUrn})` +
    `&dateRange=${dateRangeParam}` +
    `&fields=dateRange,impressions,clicks,costInLocalCurrency`;

  let res: Response | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Linkedin-Version": apiVersion,
        "X-Restli-Protocol-Version": "2.0.0",
      },
    });

    if (res.ok) break;

    const isTransient = res.status === 429 || res.status >= 500;
    if (!isTransient || attempt === maxRetries) {
      break;
    }

    const retryAfterSec = Number.parseInt(
      res.headers.get("retry-after") ?? "",
      10
    );
    const delayMs =
      Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? retryAfterSec * 1000
        : baseDelayMs * 2 ** attempt;
    await sleep(delayMs);
  }

  if (!res || !res.ok) {
    const status = res?.status ?? 502;
    const safeMsg = res ? await extractSafeLinkedInError(res) : "No response";
    console.error(
      `[linkedin-ads] ad_analytics_failed: status=${status} message=${safeMsg}`
    );
    throw new LinkedInAnalyticsError(
      status === 429 ? 429 : 502,
      status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected analytics request (HTTP ${status}): ${safeMsg}`
    );
  }

  const payload = (await res.json().catch(() => ({}))) as {
    elements?: RawAnalyticsElement[];
  };
  const elements = Array.isArray(payload.elements) ? payload.elements : [];

  // TODO: Verify costInLocalCurrency numeric vs string representation across LINKEDIN_API_VERSION releases.
  const daily: DailyAnalyticsPoint[] = elements.map((el) => ({
    date: formatElementDate(el),
    impressions: toSafeNumber(el.impressions),
    clicks: toSafeNumber(el.clicks),
    spend: roundSpend(toSafeNumber(el.costInLocalCurrency)),
  }));

  daily.sort((a, b) => a.date.localeCompare(b.date));

  let totalImpressions = 0;
  let totalClicks = 0;
  let totalSpend = 0;
  for (const row of daily) {
    totalImpressions += row.impressions;
    totalClicks += row.clicks;
    totalSpend += row.spend;
  }

  const normalizedCurrency =
    typeof params.currency === "string" && params.currency.trim()
      ? params.currency.trim()
      : null;

  return {
    totals: {
      impressions: totalImpressions,
      clicks: totalClicks,
      spend: roundSpend(totalSpend),
      currency: normalizedCurrency,
    },
    daily,
  };
}

export interface ClientAnalyticsRequest {
  workspaceId: string;
  adAccountId: string | number;
  days: number;
  store?: LinkedInStore;
  apiVersion?: string;
  now?: Date;
  retryOptions?: Pick<
    GetAdAccountAnalyticsParams,
    "maxRetries" | "baseDelayMs" | "sleep"
  >;
}

/**
 * Validates connection, r_ads_reporting scope, and ad-account ownership, then
 * fetches read-only analytics for the last 7, 30, or 90 days.
 */
export async function getAdAccountAnalyticsForClient(
  params: ClientAnalyticsRequest
): Promise<AdAccountAnalyticsReport> {
  if (!ALLOWED_ANALYTICS_DAYS.includes(params.days as AnalyticsDays)) {
    throw new LinkedInAnalyticsError(
      400,
      "invalid_request",
      "days must be 7, 30, or 90."
    );
  }

  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const connection = await store.getConnectionByWorkspace(params.workspaceId, "ads");
  if (!connection || connection.status !== "connected") {
    throw new LinkedInAnalyticsError(
      400,
      "no_connection",
      "No active LinkedIn Advertising connection found. Please connect LinkedIn first."
    );
  }

  if (!connection.grantedScopes.includes("r_ads_reporting")) {
    throw new LinkedInAnalyticsError(
      403,
      "missing_scope",
      "Missing required r_ads_reporting scope. Please disconnect and reconnect LinkedIn to grant reporting access."
    );
  }

  let targetUrn: string;
  try {
    targetUrn = toSponsoredAccountUrn(params.adAccountId);
  } catch (err) {
    throw new LinkedInAnalyticsError(
      400,
      "invalid_request",
      err instanceof Error ? err.message : "Invalid adAccountId."
    );
  }

  const ownedAccounts = await store.getAdAccountsByWorkspace(params.workspaceId);
  const matchedAccount = ownedAccounts.find(
    (acc) =>
      acc.urn === targetUrn ||
      `urn:li:sponsoredAccount:${acc.accountId}` === targetUrn
  );

  if (!matchedAccount) {
    throw new LinkedInAnalyticsError(
      404,
      "ad_account_not_found",
      "Ad account not found among your connected LinkedIn ad accounts. Please reconnect LinkedIn and ensure the ad account is registered in the app's Advertising API settings."
    );
  }

  const endDate = params.now ? new Date(params.now) : new Date();
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - (params.days - 1));

  const accessToken = decryptSecret(connection.encryptedAccessToken);

  return getAdAccountAnalytics(
    accessToken,
    targetUrn,
    {
      startDate,
      endDate,
      granularity: "DAILY",
      currency: matchedAccount.currency || null,
      ...params.retryOptions,
    },
    apiVersion
  );
}
