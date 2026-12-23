import { listLinkedInAdAccountOptions } from "@/Backend/Campaigns/Paid Ads/linkedin-ads.service";
import {
  extractMetaLeadsFromActions,
  getWorkspaceMetaUserAuth,
  listMetaAdAccounts,
  normalizeAdAccountId,
} from "@/Backend/Campaigns/Paid Ads/meta-ads.service";
import { getAdAccountAnalyticsForClient } from "@/Backend/LinkedIn/analytics";
import {
  addUsersChunkForClient,
  createAudienceForClient,
  listAudiencesForClient,
} from "@/Backend/LinkedIn/audiences";
import { metaGraphFetch } from "@/Backend/Meta/graphClient";
import { recordCrmSyncHistory } from "./crm.store";
import {
  CrmServiceError,
  type CrmReportImportRecord,
  type CrmSyncSource,
} from "./crm.types";
import {
  getImportedCrmReportDetails,
  listImportedCrmReports,
} from "./leadsImport.service";
import { hashEmailsInMemory } from "./sync.service";

export type AudienceUploadChannel = "instagram" | "facebook" | "linkedin";

export interface AdAccountOption {
  id: string;
  name: string;
  currency: string | null;
  status: string | null;
}

export interface AudienceUploadContext {
  importedReports: CrmReportImportRecord[];
  metaConnected: boolean;
  metaAccounts: AdAccountOption[];
  linkedInConnected: boolean;
  linkedInAccounts: AdAccountOption[];
}

export interface AudienceUploadOutcome {
  channel: AudienceUploadChannel;
  audienceId: string;
  audienceName: string;
  totalLeads: number;
  validEmailCount: number;
  skippedCount: number;
  uploadedCount: number;
  failedCount: number;
  matchLowerBound: number | null;
  matchUpperBound: number | null;
  matchRatePercent: number | null;
  deliveryStatus: string | null;
  operationStatus: string | null;
  syncedAt: string;
}

export interface AdManagerAudienceItem {
  id: string;
  name: string;
  subtype: string | null;
  approximateLower: number | null;
  approximateUpper: number | null;
  deliveryStatus: string | null;
  operationStatus: string | null;
  isLookalike: boolean;
  lookalikeCountry: string | null;
  lookalikeRatio: number | null;
  originAudienceId: string | null;
  createdAt: string | null;
}

export interface AdManagerAccountBalance {
  accountId: string;
  name: string;
  currency: string;
  balance: number | null;
  amountSpent: number | null;
  spendCap: number | null;
  accountStatus: string;
}

export interface AdManagerCampaignRow {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string;
  objective: string | null;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  spend: number | null;
  reach: number | null;
  impressions: number | null;
  clicks: number | null;
  leads: number | null;
}

export interface AdManagerInsightsPayload {
  channel: AudienceUploadChannel;
  adAccountId: string;
  balance: AdManagerAccountBalance | null;
  audiences: AdManagerAudienceItem[];
  campaigns: AdManagerCampaignRow[];
  lookalikeSupported: boolean;
  lookalikeNote?: string;
}

function parseMetaMoney(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  // Meta returns currency amounts in minor units (cents/paise) on account/campaign fields.
  return Math.round((num / 100) * 100) / 100;
}

function mapMetaAccountStatus(code?: number): string {
  switch (code) {
    case 1:
      return "Active";
    case 2:
      return "Disabled";
    case 3:
      return "Unsettled";
    case 7:
      return "Pending Risk Review";
    case 9:
      return "In Grace Period";
    case 101:
      return "Closed";
    default:
      return code ? `Status ${code}` : "Unknown";
  }
}

export async function getAudienceUploadContext(
  workspaceId: string
): Promise<AudienceUploadContext> {
  const [importedReports, metaRes, linkedInRes] = await Promise.all([
    listImportedCrmReports(workspaceId).catch(() => [] as CrmReportImportRecord[]),
    listMetaAdAccounts(workspaceId).catch(() => ({
      accounts: [],
      metaConnected: false,
      hasAdsRead: false,
      hasAdsManagement: false,
      hasLeadsRetrieval: false,
    })),
    listLinkedInAdAccountOptions(workspaceId).catch(() => []),
  ]);

  return {
    importedReports,
    metaConnected: metaRes.metaConnected,
    metaAccounts: metaRes.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency ?? null,
      status: null,
    })),
    linkedInConnected: linkedInRes.length > 0,
    linkedInAccounts: linkedInRes.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency ?? null,
      status: a.status ?? null,
    })),
  };
}

export async function uploadImportedReportToAdManager(params: {
  workspaceId: string;
  channel: AudienceUploadChannel;
  reportProvider: CrmSyncSource;
  reportId: string;
  adAccountId: string;
  audienceName: string;
}): Promise<AudienceUploadOutcome> {
  const adAccountId = params.adAccountId.trim();
  const audienceName = params.audienceName.trim();
  if (!adAccountId || !audienceName) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "Ad Account and Audience Name are required."
    );
  }

  const firstPage = await getImportedCrmReportDetails({
    workspaceId: params.workspaceId,
    provider: params.reportProvider,
    reportId: params.reportId,
    page: 1,
    pageSize: 200,
  });

  if (!firstPage || !firstPage.report || firstPage.leads.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "No imported leads found in this report. Import leads in Audience Builder first."
    );
  }

  const allLeads = [...firstPage.leads];
  const totalPages = Math.min(50, Math.ceil(firstPage.total / 200));
  for (let p = 2; p <= totalPages; p += 1) {
    const nextPage = await getImportedCrmReportDetails({
      workspaceId: params.workspaceId,
      provider: params.reportProvider,
      reportId: params.reportId,
      page: p,
      pageSize: 200,
    });
    if (!nextPage || nextPage.leads.length === 0) break;
    allLeads.push(...nextPage.leads);
  }

  const rawEmails = allLeads
    .map((l) => (typeof l.email === "string" ? l.email.trim() : ""))
    .filter((e) => e.length > 0);

  const { hashes, skippedInvalid } = hashEmailsInMemory(rawEmails);
  const totalLeads = allLeads.length;
  const missingEmailCount = totalLeads - rawEmails.length;
  const skippedCount = missingEmailCount + skippedInvalid;

  if (hashes.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "No valid email addresses found in the selected report to upload."
    );
  }

  let audienceId = "";
  let uploadedCount = 0;
  let failedCount = 0;
  let matchLowerBound: number | null = null;
  let matchUpperBound: number | null = null;
  let deliveryStatus: string | null = null;
  let operationStatus: string | null = null;

  if (params.channel === "facebook" || params.channel === "instagram") {
    let accessToken = "";
    try {
      const auth = await getWorkspaceMetaUserAuth(params.workspaceId);
      accessToken = auth.accessToken;
    } catch (err) {
      throw new CrmServiceError(
        400,
        "destination_not_connected",
        err instanceof Error
          ? err.message
          : "Meta Ad Account is not connected. Connect Meta under Social Integrations first."
      );
    }

    const actId = normalizeAdAccountId(adAccountId);
    const created = await metaGraphFetch<{ id?: string }>(
      `/${encodeURIComponent(actId)}/customaudiences`,
      {
        host: "facebook",
        method: "POST",
        accessToken,
        body: {
          name: audienceName,
          subtype: "CUSTOM",
          customer_file_source: "USER_PROVIDED_ONLY",
          description: `Uploaded from AdStudioX (${params.channel})`,
        },
      }
    );

    if (!created.id) {
      throw new CrmServiceError(
        502,
        "provider_rejected",
        "Meta did not return a Custom Audience ID."
      );
    }
    audienceId = created.id;

    for (let i = 0; i < hashes.length; i += 1000) {
      const chunk = hashes.slice(i, i + 1000);
      try {
        const res = await metaGraphFetch<{
          num_received?: number;
          num_invalid_entries?: number;
        }>(`/${encodeURIComponent(audienceId)}/users`, {
          host: "facebook",
          method: "POST",
          accessToken,
          body: {
            payload: {
              schema: "EMAIL_SHA256",
              data: chunk,
            },
          },
        });
        const invalid = Number(res.num_invalid_entries ?? 0);
        uploadedCount += Math.max(0, chunk.length - invalid);
        failedCount += Math.min(chunk.length, invalid);
      } catch {
        failedCount += chunk.length;
      }
    }

    try {
      const info = await metaGraphFetch<{
        approximate_count_lower_bound?: number;
        approximate_count_upper_bound?: number;
        delivery_status?: { description?: string; code?: number };
        operation_status?: { description?: string; code?: number };
      }>(`/${encodeURIComponent(audienceId)}`, {
        host: "facebook",
        method: "GET",
        accessToken,
        query: {
          fields:
            "id,name,approximate_count_lower_bound,approximate_count_upper_bound,delivery_status,operation_status",
        },
      });
      matchLowerBound =
        typeof info.approximate_count_lower_bound === "number" &&
        info.approximate_count_lower_bound >= 0
          ? info.approximate_count_lower_bound
          : null;
      matchUpperBound =
        typeof info.approximate_count_upper_bound === "number" &&
        info.approximate_count_upper_bound >= 0
          ? info.approximate_count_upper_bound
          : null;
      deliveryStatus = info.delivery_status?.description ?? null;
      operationStatus = info.operation_status?.description ?? null;
    } catch {
      // Non-fatal: Meta often needs a few minutes to populate audience status.
    }
  } else {
    const { segmentId } = await createAudienceForClient({
      workspaceId: params.workspaceId,
      adAccountId,
      audienceName,
      audienceType: "contact_list",
    });
    audienceId = segmentId;

    for (let i = 0; i < rawEmails.length; i += 1000) {
      const res = await addUsersChunkForClient({
        workspaceId: params.workspaceId,
        adAccountId,
        segmentId,
        emails: rawEmails.slice(i, i + 1000),
      });
      uploadedCount += res.succeeded;
      failedCount += res.failed;
    }
    operationStatus = "Processing on LinkedIn (24–48 hrs)";
  }

  let matchRatePercent: number | null = null;
  if (matchLowerBound !== null && uploadedCount > 0) {
    matchRatePercent = Math.min(
      100,
      Math.round((matchLowerBound / uploadedCount) * 100)
    );
  }

  const syncedAt = new Date().toISOString();

  try {
    await recordCrmSyncHistory({
      workspaceId: params.workspaceId,
      provider: params.reportProvider,
      listId: params.reportId,
      destination: params.channel === "linkedin" ? "linkedin" : "meta",
      adAccountId,
      audienceName,
      remoteAudienceId: audienceId,
      fetchedCount: totalLeads,
      validHashedCount: hashes.length,
      skippedInvalidCount: skippedCount,
      succeededCount: uploadedCount,
      failedCount,
      syncedAt,
    });
  } catch {
    // Non-fatal metadata log
  }

  return {
    channel: params.channel,
    audienceId,
    audienceName,
    totalLeads,
    validEmailCount: hashes.length,
    skippedCount,
    uploadedCount,
    failedCount,
    matchLowerBound,
    matchUpperBound,
    matchRatePercent,
    deliveryStatus,
    operationStatus,
    syncedAt,
  };
}

export async function fetchAdManagerInsights(params: {
  workspaceId: string;
  channel: AudienceUploadChannel;
  adAccountId: string;
}): Promise<AdManagerInsightsPayload> {
  const adAccountId = params.adAccountId.trim();
  if (!adAccountId) {
    throw new CrmServiceError(400, "invalid_request", "adAccountId is required.");
  }

  if (params.channel === "linkedin") {
    const linkedInAccounts = await listLinkedInAdAccountOptions(
      params.workspaceId
    );
    if (linkedInAccounts.length === 0) {
      throw new CrmServiceError(
        400,
        "destination_not_connected",
        "LinkedIn Ads is not connected."
      );
    }

    const accountMeta = linkedInAccounts.find((a) => a.id === adAccountId);

    const [rawAudiencesRes, analytics] = await Promise.all([
      listAudiencesForClient({
        workspaceId: params.workspaceId,
        adAccountId,
      }).catch(() => ({ audiences: [] })),
      getAdAccountAnalyticsForClient({
        workspaceId: params.workspaceId,
        adAccountId,
        days: 30,
      }).catch(() => null),
    ]);

    const audiences: AdManagerAudienceItem[] = rawAudiencesRes.audiences.map(
      (a) => ({
      id: a.id,
      name: a.name,
      subtype: a.type,
      approximateLower: a.approximateSize,
      approximateUpper: a.approximateSize,
      deliveryStatus: a.status,
      operationStatus: a.status,
      isLookalike: false,
      lookalikeCountry: null,
      lookalikeRatio: null,
      originAudienceId: null,
      createdAt: a.createdAt,
    }));

    const totalSpend = analytics?.totals?.spend ?? null;

    return {
      channel: "linkedin",
      adAccountId,
      balance: {
        accountId: adAccountId,
        name: accountMeta?.name || `LinkedIn ${adAccountId}`,
        currency:
          accountMeta?.currency || analytics?.totals?.currency || "USD",
        balance: null,
        amountSpent: totalSpend,
        spendCap: null,
        accountStatus: accountMeta?.status || "Active",
      },
      audiences,
      campaigns: [],
      lookalikeSupported: false,
      lookalikeNote:
        "LinkedIn retired Classic Lookalike Audiences in favor of Predictive Audiences inside LinkedIn Campaign Manager.",
    };
  }

  // Meta (Facebook / Instagram)
  let accessToken = "";
  try {
    const auth = await getWorkspaceMetaUserAuth(params.workspaceId);
    accessToken = auth.accessToken;
  } catch (err) {
    throw new CrmServiceError(
      400,
      "destination_not_connected",
      err instanceof Error ? err.message : "Meta Ads account is not connected."
    );
  }

  const actId = normalizeAdAccountId(adAccountId);

  const [accountInfo, audiencesRes, campaignsRes] = await Promise.all([
    metaGraphFetch<{
      name?: string;
      currency?: string;
      balance?: string;
      amount_spent?: string;
      spend_cap?: string;
      account_status?: number;
    }>(`/${encodeURIComponent(actId)}`, {
      host: "facebook",
      method: "GET",
      accessToken,
      query: {
        fields: "name,currency,balance,amount_spent,spend_cap,account_status",
      },
    }).catch(() => null),
    metaGraphFetch<{
      data?: Array<{
        id: string;
        name: string;
        subtype?: string;
        approximate_count_lower_bound?: number;
        approximate_count_upper_bound?: number;
        delivery_status?: { description?: string };
        operation_status?: { description?: string };
        lookalike_spec?: {
          country?: string;
          ratio?: number;
          origin?: Array<{ id?: string }>;
        };
        time_created?: number;
      }>;
    }>(`/${encodeURIComponent(actId)}/customaudiences`, {
      host: "facebook",
      method: "GET",
      accessToken,
      query: {
        fields:
          "id,name,subtype,approximate_count_lower_bound,approximate_count_upper_bound,delivery_status,operation_status,lookalike_spec,time_created",
        limit: 50,
      },
    }).catch(() => ({ data: [] })),
    metaGraphFetch<{
      data?: Array<{
        id: string;
        name: string;
        status?: string;
        effective_status?: string;
        objective?: string;
        daily_budget?: string;
        lifetime_budget?: string;
        insights?: {
          data?: Array<{
            spend?: string;
            reach?: string;
            impressions?: string;
            clicks?: string;
            actions?: Array<{ action_type?: string; value?: string }>;
          }>;
        };
      }>;
    }>(`/${encodeURIComponent(actId)}/campaigns`, {
      host: "facebook",
      method: "GET",
      accessToken,
      query: {
        fields:
          "id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(last_30d){spend,reach,impressions,clicks,actions}",
        limit: 25,
      },
    }).catch(() => ({ data: [] })),
  ]);

  const balance: AdManagerAccountBalance | null = accountInfo
    ? {
        accountId: actId,
        name: accountInfo.name || actId,
        currency: accountInfo.currency || "USD",
        balance: parseMetaMoney(accountInfo.balance),
        amountSpent: parseMetaMoney(accountInfo.amount_spent),
        spendCap: parseMetaMoney(accountInfo.spend_cap),
        accountStatus: mapMetaAccountStatus(accountInfo.account_status),
      }
    : null;

  const audiences: AdManagerAudienceItem[] = (audiencesRes.data ?? []).map(
    (a) => ({
      id: a.id,
      name: a.name,
      subtype: a.subtype ?? null,
      approximateLower:
        typeof a.approximate_count_lower_bound === "number" &&
        a.approximate_count_lower_bound >= 0
          ? a.approximate_count_lower_bound
          : null,
      approximateUpper:
        typeof a.approximate_count_upper_bound === "number" &&
        a.approximate_count_upper_bound >= 0
          ? a.approximate_count_upper_bound
          : null,
      deliveryStatus: a.delivery_status?.description ?? null,
      operationStatus: a.operation_status?.description ?? null,
      isLookalike: a.subtype === "LOOKALIKE",
      lookalikeCountry: a.lookalike_spec?.country ?? null,
      lookalikeRatio:
        typeof a.lookalike_spec?.ratio === "number"
          ? Math.round(a.lookalike_spec.ratio * 100)
          : null,
      originAudienceId: a.lookalike_spec?.origin?.[0]?.id ?? null,
      createdAt:
        typeof a.time_created === "number"
          ? new Date(a.time_created * 1000).toISOString()
          : null,
    })
  );

  const campaigns: AdManagerCampaignRow[] = (campaignsRes.data ?? []).map(
    (c) => {
      const ins = c.insights?.data?.[0];
      const spendNum = ins?.spend ? Number(ins.spend) : null;
      const reachNum = ins?.reach ? Number(ins.reach) : null;
      const impNum = ins?.impressions ? Number(ins.impressions) : null;
      const clicksNum = ins?.clicks ? Number(ins.clicks) : null;
      const leadsNum = ins?.actions
        ? extractMetaLeadsFromActions(
            ins.actions.map((act) => ({
              action_type: act.action_type || "",
              value: act.value || "0",
            }))
          )
        : null;

      return {
        id: c.id,
        name: c.name,
        status: c.status || "UNKNOWN",
        effectiveStatus: c.effective_status || c.status || "UNKNOWN",
        objective: c.objective ?? null,
        dailyBudget: parseMetaMoney(c.daily_budget),
        lifetimeBudget: parseMetaMoney(c.lifetime_budget),
        spend: Number.isFinite(spendNum) ? spendNum : null,
        reach: Number.isFinite(reachNum) ? reachNum : null,
        impressions: Number.isFinite(impNum) ? impNum : null,
        clicks: Number.isFinite(clicksNum) ? clicksNum : null,
        leads: leadsNum,
      };
    }
  );

  return {
    channel: params.channel,
    adAccountId: actId,
    balance,
    audiences,
    campaigns,
    lookalikeSupported: true,
  };
}

export async function createMetaLookalikeAudience(params: {
  workspaceId: string;
  adAccountId: string;
  originAudienceId: string;
  name: string;
  country?: string;
  ratioPercent: number;
}): Promise<{ id: string; name: string; country: string; ratioPercent: number }> {
  const name = params.name.trim();
  const originAudienceId = params.originAudienceId.trim();
  const country = (params.country || "ALL").trim().toUpperCase();
  const ratioPercent = Math.min(10, Math.max(1, Math.round(params.ratioPercent)));

  if (!name || !originAudienceId) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "Lookalike name and seed audience are required."
    );
  }

  let accessToken = "";
  try {
    const auth = await getWorkspaceMetaUserAuth(params.workspaceId);
    accessToken = auth.accessToken;
  } catch (err) {
    throw new CrmServiceError(
      400,
      "destination_not_connected",
      err instanceof Error ? err.message : "Meta Ads account is not connected."
    );
  }

  const actId = normalizeAdAccountId(params.adAccountId);
  const ratio = Number((ratioPercent / 100).toFixed(2));

  // Meta Graph API v27+ removed country/location_spec from lookalike_spec;
  // delivery locations are chosen on the ad set level instead.
  const created = await metaGraphFetch<{ id?: string }>(
    `/${encodeURIComponent(actId)}/customaudiences`,
    {
      host: "facebook",
      method: "POST",
      accessToken,
      body: {
        name,
        subtype: "LOOKALIKE",
        origin_audience_id: originAudienceId,
        lookalike_spec: JSON.stringify({
          type: "similarity",
          ratio,
        }),
      },
    }
  );

  if (!created.id) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      "Meta did not return a Lookalike Audience ID."
    );
  }

  return {
    id: created.id,
    name,
    country,
    ratioPercent,
  };
}

