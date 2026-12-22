import { getPublicAppOrigin } from "@/Backend/Config/env";
import { decryptSecret } from "@/Backend/Security/crypto";
import {
  decryptCrmToken,
  getCrmAppConfig,
  getCrmConnection,
  upsertCrmConnection,
} from "./crm.store";
import {
  CrmServiceError,
  type CrmContactList,
  type CrmFieldDefinition,
  type CrmReportDescriptor,
} from "./crm.types";
import type { RawImportedCrmLead } from "./hubspot.service";

const ZOHO_ACCOUNTS_HOSTS: Record<string, string> = {
  in: "https://accounts.zoho.in",
  com: "https://accounts.zoho.com",
  eu: "https://accounts.zoho.eu",
  au: "https://accounts.zoho.com.au",
};

const ZOHO_API_HOSTS: Record<string, string> = {
  in: "https://www.zohoapis.in",
  com: "https://www.zohoapis.com",
  eu: "https://www.zohoapis.eu",
  au: "https://www.zohoapis.com.au",
};

export function isZohoConfigured(): boolean {
  return Boolean(
    process.env.ZOHO_CLIENT_ID?.trim() &&
      process.env.ZOHO_CLIENT_SECRET?.trim()
  );
}

export function resolveZohoConfig(
  requestOrigin?: string,
  regionRaw?: string
): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  region: string;
  accountsHost: string;
  apiHost: string;
} {
  const clientId = process.env.ZOHO_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.ZOHO_CLIENT_SECRET?.trim() || "";
  const region = (
    regionRaw ||
    process.env.ZOHO_REGION?.trim() ||
    "in"
  ).toLowerCase();
  const safeRegion = ZOHO_ACCOUNTS_HOSTS[region] ? region : "in";
  const envRedirect = process.env.ZOHO_REDIRECT_URI?.trim();
  const redirectUri =
    envRedirect || `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`;

  if (!clientId || !clientSecret) {
    throw new CrmServiceError(
      503,
      "not_configured",
      "Zoho CRM OAuth credentials are not configured. Enter your Zoho Client ID and Client Secret to connect."
    );
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    region: safeRegion,
    accountsHost: ZOHO_ACCOUNTS_HOSTS[safeRegion],
    apiHost: ZOHO_API_HOSTS[safeRegion],
  };
}

export async function resolveWorkspaceZohoConfig(
  workspaceId: string,
  requestOrigin?: string,
  regionRaw?: string
): Promise<{
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  region: string;
  accountsHost: string;
  apiHost: string;
  source: "workspace" | "env";
}> {
  const appCfg = await getCrmAppConfig(workspaceId, "zoho");
  const envRedirect = process.env.ZOHO_REDIRECT_URI?.trim();
  const redirectUri =
    envRedirect || `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`;

  if (appCfg?.clientId && appCfg?.encryptedClientSecret) {
    const region = (regionRaw || appCfg.region || "in").toLowerCase();
    const safeRegion = ZOHO_ACCOUNTS_HOSTS[region] ? region : "in";
    return {
      clientId: appCfg.clientId,
      clientSecret: decryptSecret(appCfg.encryptedClientSecret),
      redirectUri,
      region: safeRegion,
      accountsHost: ZOHO_ACCOUNTS_HOSTS[safeRegion],
      apiHost: ZOHO_API_HOSTS[safeRegion],
      source: "workspace",
    };
  }

  const envCfg = resolveZohoConfig(requestOrigin, regionRaw);
  return { ...envCfg, source: "env" };
}

export function buildZohoAuthUrl(
  state: string,
  requestOrigin?: string,
  region?: string,
  customClientId?: string
): string {
  const safeRegion =
    region && ZOHO_ACCOUNTS_HOSTS[region.toLowerCase()]
      ? region.toLowerCase()
      : "in";
  const cfg = customClientId
    ? {
        clientId: customClientId,
        redirectUri:
          process.env.ZOHO_REDIRECT_URI?.trim() ||
          `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`,
        accountsHost: ZOHO_ACCOUNTS_HOSTS[safeRegion],
      }
    : resolveZohoConfig(requestOrigin, region);

  const url = new URL(`${cfg.accountsHost}/oauth/v2/auth`);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set(
    "scope",
    "ZohoCRM.modules.contacts.READ,ZohoCRM.modules.leads.READ,ZohoCRM.settings.custom_views.READ,ZohoCRM.settings.fields.READ,ZohoCRM.users.READ,ZohoCRM.coql.READ"
  );
  url.searchParams.set("state", state);
  return url.toString();
}

export async function buildWorkspaceZohoAuthUrl(
  workspaceId: string,
  state: string,
  requestOrigin?: string,
  region?: string
): Promise<{ authUrl: string; redirectUri: string; region: string }> {
  const cfg = await resolveWorkspaceZohoConfig(
    workspaceId,
    requestOrigin,
    region
  );
  return {
    authUrl: buildZohoAuthUrl(state, requestOrigin, cfg.region, cfg.clientId),
    redirectUri: cfg.redirectUri,
    region: cfg.region,
  };
}

export async function exchangeZohoCode(params: {
  workspaceId?: string;
  code: string;
  redirectUri: string;
  region?: string;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  apiBaseUrl: string;
  region: string;
  accountLabel: string;
}> {
  const cfg = params.workspaceId
    ? await resolveWorkspaceZohoConfig(
        params.workspaceId,
        undefined,
        params.region
      )
    : resolveZohoConfig(undefined, params.region);

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const res = await fetch(`${cfg.accountsHost}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      `Zoho token exchange failed (HTTP ${res.status}).`
    );
  }

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    api_domain?: string;
  };
  if (!data.access_token) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      "Zoho did not return an access token."
    );
  }

  const apiBaseUrl = data.api_domain || cfg.apiHost;
  let accountLabel = `Zoho CRM (${cfg.region.toUpperCase()})`;
  try {
    const orgRes = await fetch(`${apiBaseUrl}/crm/v6/org`, {
      headers: { Authorization: `Zoho-oauthtoken ${data.access_token}` },
    });
    if (orgRes.ok) {
      const orgData = (await orgRes.json()) as {
        org?: Array<{ company_name?: string; domain_name?: string }>;
      };
      const firstOrg = orgData.org?.[0];
      if (firstOrg?.company_name) {
        accountLabel = `${firstOrg.company_name} (${cfg.region.toUpperCase()})`;
      }
    }
  } catch {
    // Non-fatal metadata lookup
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
    apiBaseUrl,
    region: cfg.region,
    accountLabel,
  };
}

export async function revokeZohoConnectionTokens(
  workspaceId: string
): Promise<void> {
  const conn = await getCrmConnection(workspaceId, "zoho");
  if (!conn?.encryptedRefreshToken) return;
  try {
    const refreshToken = decryptCrmToken(conn.encryptedRefreshToken);
    if (!refreshToken) return;
    const region = (conn.region || "in").toLowerCase();
    const accountsHost = ZOHO_ACCOUNTS_HOSTS[region] || ZOHO_ACCOUNTS_HOSTS.in;
    await fetch(
      `${accountsHost}/oauth/v2/token/revoke?token=${encodeURIComponent(
        refreshToken
      )}`,
      { method: "POST" }
    );
  } catch {
    // Best-effort revocation; local workspace cleanup always proceeds
  }
}

async function getValidZohoAccess(workspaceId: string): Promise<{
  accessToken: string;
  apiBaseUrl: string;
}> {
  const conn = await getCrmConnection(workspaceId, "zoho");
  if (!conn || conn.status !== "connected") {
    throw new CrmServiceError(
      400,
      "not_connected",
      "Zoho CRM is not connected for this workspace."
    );
  }

  const region = conn.region || "in";
  const apiBaseUrl =
    conn.apiBaseUrl || ZOHO_API_HOSTS[region] || ZOHO_API_HOSTS.in;
  const expiresSoon =
    conn.accessTokenExpiresAt &&
    conn.accessTokenExpiresAt.getTime() < Date.now() + 60_000;

  if (!expiresSoon) {
    return {
      accessToken: decryptCrmToken(conn.encryptedAccessToken),
      apiBaseUrl,
    };
  }

  if (!conn.encryptedRefreshToken) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "Zoho CRM token expired. Please reconnect Zoho CRM."
    );
  }

  const cfg = await resolveWorkspaceZohoConfig(workspaceId, undefined, region);
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    refresh_token: decryptCrmToken(conn.encryptedRefreshToken),
  });
  const res = await fetch(`${cfg.accountsHost}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "Failed to refresh Zoho CRM token. Please reconnect."
    );
  }
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "Zoho refresh returned no token."
    );
  }

  await upsertCrmConnection({
    workspaceId,
    provider: "zoho",
    accessToken: data.access_token,
    refreshToken: decryptCrmToken(conn.encryptedRefreshToken),
    accessTokenExpiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
    accountLabel: conn.accountLabel,
    apiBaseUrl,
    region,
    connectedByUserId: conn.connectedByUserId,
  });

  return { accessToken: data.access_token, apiBaseUrl };
}

export async function listZohoContactLists(
  workspaceId: string
): Promise<CrmContactList[]> {
  const { accessToken, apiBaseUrl } = await getValidZohoAccess(workspaceId);
  const lists: CrmContactList[] = [
    {
      id: "module:Contacts",
      provider: "zoho",
      name: "Zoho CRM — All Contacts",
      estimatedCount: null,
      listType: "MODULE",
    },
    {
      id: "module:Leads",
      provider: "zoho",
      name: "Zoho CRM — All Leads",
      estimatedCount: null,
      listType: "MODULE",
    },
  ];

  for (const mod of ["Contacts", "Leads"] as const) {
    try {
      const res = await fetch(
        `${apiBaseUrl}/crm/v6/settings/custom_views?module=${mod}`,
        { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        custom_views?: Array<{ id?: string; display_value?: string; name?: string }>;
      };
      for (const cv of data.custom_views ?? []) {
        if (!cv.id) continue;
        lists.push({
          id: `cv:${mod}:${cv.id}`,
          provider: "zoho",
          name: `${mod}: ${cv.display_value || cv.name || cv.id}`,
          estimatedCount: null,
          listType: "CUSTOM_VIEW",
        });
      }
    } catch {
      // Optional custom views lookup
    }
  }

  return lists;
}

async function runZohoCoqlCount(
  apiBaseUrl: string,
  accessToken: string,
  selectQuery: string
): Promise<number | null> {
  try {
    const res = await fetch(`${apiBaseUrl}/crm/v6/coql`, {
      method: "POST",
      headers: {
        Authorization: `Zoho-oauthtoken ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ select_query: selectQuery }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const first = data.data?.[0];
    if (!first) return 0;
    const rawVal = Object.values(first)[0];
    const parsed = Number(rawVal);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function runZohoCustomViewCount(
  apiBaseUrl: string,
  accessToken: string,
  moduleName: "Leads" | "Contacts",
  cvid?: string
): Promise<number | null> {
  try {
    const url = new URL(`${apiBaseUrl}/crm/v6/${moduleName}`);
    url.searchParams.set("fields", "id");
    url.searchParams.set("per_page", "200");
    url.searchParams.set("page", "1");
    if (cvid) url.searchParams.set("cvid", cvid);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    if (res.status === 204) return 0;
    if (!res.ok) return null;
    const data = (await res.json()) as {
      data?: unknown[];
      info?: { count?: number; more_records?: boolean };
    };
    if (!data.info?.more_records) {
      return data.data?.length ?? 0;
    }
    // More than 200 records exist; count quickly via info.count hint or null
    return null;
  } catch {
    return null;
  }
}

/**
 * Discovers Zoho CRM Reports (Sales Rep Owners + Leads/Contacts Custom Views)
 * with exact counts without downloading all lead rows.
 */
export async function listZohoReports(
  workspaceId: string
): Promise<CrmReportDescriptor[]> {
  const { accessToken, apiBaseUrl } = await getValidZohoAccess(workspaceId);
  const reports: CrmReportDescriptor[] = [];

  // 1. All Leads & All Contacts Totals
  const [totalLeads, totalContacts] = await Promise.all([
    runZohoCoqlCount(
      apiBaseUrl,
      accessToken,
      "SELECT COUNT(id) FROM Leads WHERE id is not null"
    ),
    runZohoCoqlCount(
      apiBaseUrl,
      accessToken,
      "SELECT COUNT(id) FROM Contacts WHERE id is not null"
    ),
  ]);

  reports.push({
    reportId: "module:Leads",
    provider: "zoho",
    reportName: "All Zoho Leads",
    reportType: "all",
    leadCount: totalLeads,
    subtitle: "Complete Leads module",
  });
  reports.push({
    reportId: "module:Contacts",
    provider: "zoho",
    reportName: "All Zoho Contacts",
    reportType: "all",
    leadCount: totalContacts,
    subtitle: "Complete Contacts module",
  });

  // 2. Sales Reps / Users -> exact per-Rep Leads count via COQL
  try {
    const usersRes = await fetch(
      `${apiBaseUrl}/crm/v6/users?type=ActiveUsers`,
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
    );
    if (usersRes.ok) {
      const usersData = (await usersRes.json()) as {
        users?: Array<{ id?: string; full_name?: string; email?: string }>;
      };
      const users = (usersData.users ?? []).filter((u) => Boolean(u.id));
      const repCounts = await Promise.all(
        users.slice(0, 30).map(async (u) => {
          const uid = String(u.id);
          const count = await runZohoCoqlCount(
            apiBaseUrl,
            accessToken,
            `SELECT COUNT(id) FROM Leads WHERE Owner = '${uid}'`
          );
          return {
            reportId: `owner:Leads:${uid}`,
            provider: "zoho" as const,
            reportName: u.full_name || u.email || `Rep ${uid}`,
            reportType: "owner_rep" as const,
            leadCount: count,
            subtitle: u.email ? `Sales Rep · ${u.email}` : `Owner ID: ${uid}`,
          };
        })
      );
      for (const rep of repCounts) {
        reports.push(rep);
      }
    }
  } catch {
    // Non-fatal if ZohoCRM.users.READ wasn't granted
  }

  // 3. Leads & Contacts Custom Views (act as saved reports in Zoho)
  for (const mod of ["Leads", "Contacts"] as const) {
    try {
      const res = await fetch(
        `${apiBaseUrl}/crm/v6/settings/custom_views?module=${mod}`,
        { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        custom_views?: Array<{
          id?: string;
          display_value?: string;
          name?: string;
        }>;
      };
      const views = (data.custom_views ?? []).filter((cv) => Boolean(cv.id));
      const enriched = await Promise.all(
        views.slice(0, 20).map(async (cv) => {
          const cvId = String(cv.id);
          const count = await runZohoCustomViewCount(
            apiBaseUrl,
            accessToken,
            mod,
            cvId
          );
          return {
            reportId: `cv:${mod}:${cvId}`,
            provider: "zoho" as const,
            reportName: `${mod}: ${cv.display_value || cv.name || cvId}`,
            reportType: "custom_view" as const,
            leadCount: count,
            subtitle: `Zoho ${mod} Custom View`,
          };
        })
      );
      for (const view of enriched) {
        reports.push(view);
      }
    } catch {
      // Optional custom views lookup
    }
  }

  return reports;
}

const ZOHO_FALLBACK_FIELDS: CrmFieldDefinition[] = [
  { key: "Full_Name", label: "Full Name", type: "text" },
  { key: "First_Name", label: "First Name", type: "text" },
  { key: "Last_Name", label: "Last Name", type: "text" },
  { key: "Email", label: "Email", type: "email" },
  { key: "Phone", label: "Phone", type: "phone" },
  { key: "Mobile", label: "Mobile", type: "phone" },
  { key: "Company", label: "Company", type: "text" },
  { key: "Designation", label: "Title / Designation", type: "text" },
  { key: "Lead_Status", label: "Lead Status", type: "picklist" },
  { key: "Lead_Source", label: "Lead Source", type: "picklist" },
  { key: "Owner", label: "Lead Owner / Sales Rep", type: "ownerlookup" },
  { key: "City", label: "City", type: "text" },
  { key: "State", label: "State", type: "text" },
  { key: "Country", label: "Country", type: "text" },
  { key: "Created_Time", label: "Created Time", type: "datetime" },
];

async function fetchZohoModuleFieldCatalog(
  apiBaseUrl: string,
  accessToken: string,
  moduleName: "Leads" | "Contacts"
): Promise<CrmFieldDefinition[]> {
  try {
    const res = await fetch(
      `${apiBaseUrl}/crm/v6/settings/fields?module=${moduleName}`,
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
    );
    if (!res.ok) return ZOHO_FALLBACK_FIELDS;
    const data = (await res.json()) as {
      fields?: Array<{
        api_name?: string;
        field_label?: string;
        data_type?: string;
        view_type?: { view?: boolean };
      }>;
    };
    const fields: CrmFieldDefinition[] = [];
    for (const f of data.fields ?? []) {
      if (!f.api_name) continue;
      if (f.view_type?.view === false) continue;
      fields.push({
        key: f.api_name,
        label: f.field_label || f.api_name,
        type: f.data_type,
      });
    }
    return fields.length > 0 ? fields : ZOHO_FALLBACK_FIELDS;
  } catch {
    return ZOHO_FALLBACK_FIELDS;
  }
}

function flattenZohoFieldValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return String(val).trim();
  }
  if (Array.isArray(val)) {
    return val
      .map((item) => flattenZohoFieldValue(item))
      .filter(Boolean)
      .join(", ");
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj.name === "string" && obj.name.trim()) return obj.name.trim();
    if (typeof obj.email === "string" && obj.email.trim()) return obj.email.trim();
    if (typeof obj.id === "string" || typeof obj.id === "number") {
      return String(obj.id);
    }
  }
  return "";
}

function normalizeZohoRow(row: Record<string, unknown>): RawImportedCrmLead {
  const fields: Record<string, string> = {};
  for (const [k, raw] of Object.entries(row)) {
    if (k.startsWith("$")) continue;
    const str = flattenZohoFieldValue(raw);
    if (str) fields[k] = str;
  }
  const fullName =
    fields.Full_Name ||
    [fields.First_Name, fields.Last_Name].filter(Boolean).join(" ").trim();
  if (fullName && !fields.Full_Name) {
    fields.Full_Name = fullName;
  }
  const id = String(row.id || fields.Email || fields.Phone || fields.Mobile || "").trim();
  if (id && !fields.id) {
    fields.id = id;
  }

  return {
    externalLeadId: id,
    email: fields.Email || null,
    displayName: fullName || fields.Email || fields.Company || (id ? `Lead ${id}` : null),
    fields,
  };
}

/**
 * Selectively imports ONLY the leads matching the chosen Zoho report
 * (`owner:Leads:<userId>`, `cv:<Module>:<cvid>`, or `module:<Module>`) with ALL fields.
 */
export async function fetchZohoReportLeads(
  workspaceId: string,
  reportId: string,
  maxLeads = 2000
): Promise<{
  leads: RawImportedCrmLead[];
  availableFields: CrmFieldDefinition[];
}> {
  const { accessToken, apiBaseUrl } = await getValidZohoAccess(workspaceId);

  let moduleName: "Leads" | "Contacts" = "Leads";
  let cvid: string | null = null;
  let ownerUserId: string | null = null;

  if (reportId.startsWith("owner:")) {
    const parts = reportId.split(":");
    moduleName = parts[1] === "Contacts" ? "Contacts" : "Leads";
    ownerUserId = parts[2] || null;
  } else if (reportId.startsWith("cv:")) {
    const [, mod, id] = reportId.split(":");
    moduleName = mod === "Contacts" ? "Contacts" : "Leads";
    cvid = id || null;
  } else if (reportId === "module:Contacts") {
    moduleName = "Contacts";
  } else {
    moduleName = "Leads";
  }

  const catalog = await fetchZohoModuleFieldCatalog(
    apiBaseUrl,
    accessToken,
    moduleName
  );
  const prioritizedKeys = [
    "Full_Name",
    "First_Name",
    "Last_Name",
    "Email",
    "Phone",
    "Mobile",
    "Company",
    "Designation",
    "Lead_Status",
    "Lead_Source",
    "Owner",
    "City",
    "State",
    "Country",
    "Created_Time",
  ];
  const requestedFields = Array.from(
    new Set([...prioritizedKeys, ...catalog.map((f) => f.key)])
  ).slice(0, 50);

  const leads: RawImportedCrmLead[] = [];

  if (ownerUserId) {
    let offset = 0;
    while (leads.length < maxLeads) {
      const selectQuery = `SELECT ${requestedFields.join(
        ", "
      )} FROM ${moduleName} WHERE Owner = '${ownerUserId}' LIMIT 200 OFFSET ${offset}`;

      const res = await fetch(`${apiBaseUrl}/crm/v6/coql`, {
        method: "POST",
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ select_query: selectQuery }),
      });

      if (res.status === 204) break;
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `Zoho CRM COQL report import failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        data?: Array<Record<string, unknown>>;
        info?: { more_records?: boolean };
      };
      const rows = data.data ?? [];
      for (const row of rows) {
        leads.push(normalizeZohoRow(row));
      }
      if (!data.info?.more_records || rows.length === 0) break;
      offset += rows.length;
    }
  } else {
    let page = 1;
    while (leads.length < maxLeads && page <= 25) {
      const url = new URL(`${apiBaseUrl}/crm/v6/${moduleName}`);
      url.searchParams.set("fields", requestedFields.join(","));
      url.searchParams.set("per_page", "200");
      url.searchParams.set("page", String(page));
      if (cvid) url.searchParams.set("cvid", cvid);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
      });
      if (res.status === 204) break;
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `Zoho CRM ${moduleName} import failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        data?: Array<Record<string, unknown>>;
        info?: { more_records?: boolean };
      };
      const rows = data.data ?? [];
      for (const row of rows) {
        leads.push(normalizeZohoRow(row));
      }
      if (!data.info?.more_records || rows.length === 0) break;
      page += 1;
    }
  }

  const sampleMap = new Map<string, string>();
  for (const lead of leads) {
    for (const [k, v] of Object.entries(lead.fields)) {
      if (!sampleMap.has(k) && v) sampleMap.set(k, v);
    }
  }

  const merged = new Map<string, CrmFieldDefinition>();
  for (const f of catalog) {
    merged.set(f.key, { ...f, sampleValue: sampleMap.get(f.key) });
  }
  for (const [k, sample] of sampleMap.entries()) {
    if (!merged.has(k)) {
      merged.set(k, { key: k, label: k.replace(/_/g, " "), sampleValue: sample });
    }
  }

  const availableFields = Array.from(merged.values()).sort((a, b) => {
    const aHas = a.sampleValue ? 0 : 1;
    const bHas = b.sampleValue ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    return a.label.localeCompare(b.label);
  });

  return {
    leads: leads.slice(0, maxLeads),
    availableFields,
  };
}

/**
 * Legacy helper preserved for backward compatibility with One-Click Audience Sync.
 * Fetches Zoho CRM contact/lead emails strictly in memory for SHA-256 hashing.
 */
export async function fetchZohoListEmailsInMemory(
  workspaceId: string,
  listId: string,
  maxContacts = 5000
): Promise<string[]> {
  const { accessToken, apiBaseUrl } = await getValidZohoAccess(workspaceId);
  let moduleName: "Contacts" | "Leads" = "Contacts";
  let cvid: string | null = null;

  if (listId === "module:Leads") {
    moduleName = "Leads";
  } else if (listId.startsWith("cv:")) {
    const [, mod, id] = listId.split(":");
    moduleName = mod === "Leads" ? "Leads" : "Contacts";
    cvid = id || null;
  }

  const emails: string[] = [];
  let page = 1;
  while (emails.length < maxContacts && page <= 25) {
    const url = new URL(`${apiBaseUrl}/crm/v6/${moduleName}`);
    url.searchParams.set("fields", "Email");
    url.searchParams.set("per_page", "200");
    url.searchParams.set("page", String(page));
    if (cvid) url.searchParams.set("cvid", cvid);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    if (res.status === 204) break;
    if (!res.ok) {
      throw new CrmServiceError(
        502,
        "provider_rejected",
        `Zoho CRM ${moduleName} fetch failed (HTTP ${res.status}).`
      );
    }
    const data = (await res.json()) as {
      data?: Array<{ Email?: string }>;
      info?: { more_records?: boolean };
    };
    for (const row of data.data ?? []) {
      if (row.Email) emails.push(row.Email);
    }
    if (!data.info?.more_records) break;
    page += 1;
  }

  return emails.slice(0, maxContacts);
}
