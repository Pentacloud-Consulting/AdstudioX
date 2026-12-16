import { CampaignAnalysisServiceError } from "../Campaign Analysis/analysis.types";
import { decryptSecret } from "@/Backend/Security/crypto";
import { toSponsoredAccountUrn } from "@/Backend/lib/linkedin/audiences";
import { LINKEDIN_AD_ANALYTICS_URL } from "@/Backend/lib/linkedin/analytics";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import type {
  LinkedInAdAccountOption,
  PaidAdBreakdownRow,
  PaidCampaignMetricsSummary,
  PaidDailyMetricPoint,
} from "./paid.types";

interface RawLinkedInAnalyticsElement {
  impressions?: number | string;
  clicks?: number | string;
  costInLocalCurrency?: number | string;
  oneClickLeads?: number | string;
  externalWebsiteConversions?: number | string;
  pivotValues?: string[];
  dateRange?: {
    start?: { year?: number; month?: number; day?: number };
  };
}

function safeNum(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const parsed = Number.parseFloat(val.trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildLinkedInDateRangeParam(fromDate: string, toDate: string): string {
  const s = fromDate.slice(0, 10).split("-").map(Number);
  const e = toDate.slice(0, 10).split("-").map(Number);
  return `(start:(year:${s[0]},month:${s[1]},day:${s[2]}),end:(year:${e[0]},month:${e[1]},day:${e[2]}))`;
}

export async function listLinkedInAdAccountOptions(
  workspaceId: string
): Promise<LinkedInAdAccountOption[]> {
  const accounts = await linkedInStore
    .getAdAccountsByWorkspace(workspaceId)
    .catch(() => []);
  return accounts.map((acc) => ({
    id: acc.accountId,
    urn: acc.urn,
    name: acc.name,
    currency: acc.currency || "USD",
    status: acc.status || "ACTIVE",
  }));
}

export async function fetchLinkedInPaidCampaignAnalytics(params: {
  workspaceId: string;
  adAccountId?: string | null;
  campaignName: string;
  plannedBudget: number;
  fallbackCurrency: string;
  fromDate: string;
  toDate: string;
}): Promise<PaidCampaignMetricsSummary> {
  const conn = await linkedInStore.getConnectionByWorkspace(
    params.workspaceId,
    "ads"
  );
  if (!conn || conn.status !== "connected") {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "No active LinkedIn Ads connection found. Connect LinkedIn under Social Integrations first.",
      400
    );
  }

  if (!conn.grantedScopes.includes("r_ads_reporting")) {
    throw new CampaignAnalysisServiceError(
      "missing_permission",
      "LinkedIn connection is missing r_ads_reporting permission.",
      403
    );
  }

  const accounts = await linkedInStore.getAdAccountsByWorkspace(
    params.workspaceId
  );
  const targetAccount =
    (params.adAccountId
      ? accounts.find(
          (a) => a.accountId === params.adAccountId || a.urn === params.adAccountId
        )
      : undefined) ?? accounts[0];

  if (!targetAccount) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "No LinkedIn Ad Account discovered. Sync your LinkedIn Ad Account under Social Integrations.",
      400
    );
  }

  const apiVersion = process.env.LINKEDIN_API_VERSION?.trim() || "202601";
  const accessToken = decryptSecret(conn.encryptedAccessToken);
  const accountUrn = toSponsoredAccountUrn(targetAccount.accountId);
  const encodedUrn = encodeURIComponent(accountUrn);
  const dateRange = buildLinkedInDateRangeParam(params.fromDate, params.toDate);

  const fetchAnalytics = async (fields: string, pivot: "ACCOUNT" | "CAMPAIGN") => {
    const url =
      `${LINKEDIN_AD_ANALYTICS_URL}?q=analytics` +
      `&pivot=${pivot}` +
      `&timeGranularity=${pivot === "ACCOUNT" ? "DAILY" : "ALL"}` +
      `&accounts=List(${encodedUrn})` +
      `&dateRange=${dateRange}` +
      `&fields=${fields}`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Linkedin-Version": apiVersion,
        "X-Restli-Protocol-Version": "2.0.0",
      },
    });
    if (!res.ok) return { ok: false as const, status: res.status, elements: [] };
    const data = (await res.json().catch(() => ({}))) as {
      elements?: RawLinkedInAnalyticsElement[];
    };
    return {
      ok: true as const,
      status: res.status,
      elements: Array.isArray(data.elements) ? data.elements : [],
    };
  };

  let dailyRes = await fetchAnalytics(
    "dateRange,impressions,clicks,costInLocalCurrency,oneClickLeads,externalWebsiteConversions",
    "ACCOUNT"
  );
  if (!dailyRes.ok) {
    dailyRes = await fetchAnalytics(
      "dateRange,impressions,clicks,costInLocalCurrency",
      "ACCOUNT"
    );
  }

  if (!dailyRes.ok) {
    if (dailyRes.status === 401) {
      throw new CampaignAnalysisServiceError(
        "token_expired",
        "LinkedIn Ads token expired. Reconnect LinkedIn in Social Integrations.",
        401
      );
    }
    if (dailyRes.status === 429) {
      throw new CampaignAnalysisServiceError(
        "rate_limited",
        "LinkedIn API rate limit reached. Please retry in a few minutes.",
        429
      );
    }
    throw new CampaignAnalysisServiceError(
      "timeout",
      `LinkedIn Ad Analytics returned HTTP ${dailyRes.status}.`,
      502
    );
  }

  const campaignPivotRes = await fetchAnalytics(
    "pivotValues,impressions,clicks,costInLocalCurrency,oneClickLeads,externalWebsiteConversions",
    "CAMPAIGN"
  ).catch(() => ({ ok: false as const, status: 500, elements: [] as RawLinkedInAnalyticsElement[] }));

  const daily: PaidDailyMetricPoint[] = dailyRes.elements
    .map((el) => {
      const st = el.dateRange?.start;
      const dateStr =
        st?.year && st?.month && st?.day
          ? `${st.year}-${String(st.month).padStart(2, "0")}-${String(st.day).padStart(2, "0")}`
          : "";
      const leads = Math.round(
        safeNum(el.oneClickLeads) + safeNum(el.externalWebsiteConversions)
      );
      return {
        date: dateStr,
        spend: round2(safeNum(el.costInLocalCurrency)),
        impressions: Math.round(safeNum(el.impressions)),
        clicks: Math.round(safeNum(el.clicks)),
        leads,
      };
    })
    .filter((d) => Boolean(d.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const spend = round2(daily.reduce((s, d) => s + d.spend, 0));
  const impressions = daily.reduce((s, d) => s + d.impressions, 0);
  const clicks = daily.reduce((s, d) => s + d.clicks, 0);
  const leads = daily.reduce((s, d) => s + d.leads, 0);

  const ctr =
    impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : null;
  const cpc = clicks > 0 ? round2(spend / clicks) : null;
  const cpm = impressions > 0 ? round2((spend / impressions) * 1000) : null;
  const costPerLead = leads > 0 ? round2(spend / leads) : null;

  const budgetRemaining =
    params.plannedBudget > 0 ? round2(params.plannedBudget - spend) : null;
  const budgetUtilizationPct =
    params.plannedBudget > 0
      ? Number(((spend / params.plannedBudget) * 100).toFixed(1))
      : null;

  const ads: PaidAdBreakdownRow[] = campaignPivotRes.elements.map((el, idx) => {
    const rowSpend = round2(safeNum(el.costInLocalCurrency));
    const rowImpr = Math.round(safeNum(el.impressions));
    const rowClicks = Math.round(safeNum(el.clicks));
    const rowLeads = Math.round(
      safeNum(el.oneClickLeads) + safeNum(el.externalWebsiteConversions)
    );
    const urn = el.pivotValues?.[0] || `campaign-${idx + 1}`;
    return {
      id: urn,
      name: urn.includes(":") ? `Sponsored Campaign #${urn.split(":").pop()}` : urn,
      status: "ACTIVE",
      spend: rowSpend,
      impressions: rowImpr,
      reach: null,
      clicks: rowClicks,
      ctr: rowImpr > 0 ? Number(((rowClicks / rowImpr) * 100).toFixed(2)) : null,
      cpc: rowClicks > 0 ? round2(rowSpend / rowClicks) : null,
      leads: rowLeads,
      costPerLead: rowLeads > 0 ? round2(rowSpend / rowLeads) : null,
    };
  });

  return {
    adAccountId: targetAccount.accountId,
    adAccountName: targetAccount.name,
    remoteCampaignId: null,
    remoteStatus: targetAccount.status,
    currency: targetAccount.currency || params.fallbackCurrency || "USD",
    plannedBudget: params.plannedBudget,
    spend,
    budgetRemaining,
    budgetUtilizationPct,
    impressions,
    reach: null,
    clicks,
    ctr,
    cpc,
    cpm,
    leads,
    costPerLead,
    daily,
    ads,
    note: `Live LinkedIn Ads Analytics for ${targetAccount.name} (${targetAccount.accountId}) over ${params.fromDate} → ${params.toDate}.`,
  };
}
