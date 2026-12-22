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

const HUBSPOT_AUTH_URL = "https://app.hubspot.com/oauth/authorize";
const HUBSPOT_TOKEN_URL = "https://api.hubapi.com/oauth/v1/token";
const HUBSPOT_API_BASE = "https://api.hubapi.com";

export interface RawImportedCrmLead {
  externalLeadId: string;
  email: string | null;
  displayName: string | null;
  fields: Record<string, string>;
}

export function isHubSpotConfigured(): boolean {
  return Boolean(
    process.env.HUBSPOT_CLIENT_ID?.trim() &&
      process.env.HUBSPOT_CLIENT_SECRET?.trim()
  );
}

export function resolveHubSpotConfig(requestOrigin?: string): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} {
  const clientId = process.env.HUBSPOT_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.HUBSPOT_CLIENT_SECRET?.trim() || "";
  const envRedirect = process.env.HUBSPOT_REDIRECT_URI?.trim();
  const redirectUri =
    envRedirect || `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`;

  if (!clientId || !clientSecret) {
    throw new CrmServiceError(
      503,
      "not_configured",
      "HubSpot OAuth credentials are not configured. Enter your HubSpot Client ID and Client Secret to connect."
    );
  }

  return { clientId, clientSecret, redirectUri };
}

export async function resolveWorkspaceHubSpotConfig(
  workspaceId: string,
  requestOrigin?: string
): Promise<{
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  source: "workspace" | "env";
}> {
  const appCfg = await getCrmAppConfig(workspaceId, "hubspot");
  const envRedirect = process.env.HUBSPOT_REDIRECT_URI?.trim();
  const redirectUri =
    envRedirect || `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`;

  if (appCfg?.clientId && appCfg?.encryptedClientSecret) {
    return {
      clientId: appCfg.clientId,
      clientSecret: decryptSecret(appCfg.encryptedClientSecret),
      redirectUri,
      source: "workspace",
    };
  }

  const envCfg = resolveHubSpotConfig(requestOrigin);
  return { ...envCfg, source: "env" };
}

export function buildHubSpotAuthUrl(
  state: string,
  requestOrigin?: string,
  customClientId?: string
): string {
  const cfg = customClientId
    ? {
        clientId: customClientId,
        redirectUri:
          process.env.HUBSPOT_REDIRECT_URI?.trim() ||
          `${getPublicAppOrigin(requestOrigin)}/api/crm/callback`,
      }
    : resolveHubSpotConfig(requestOrigin);

  const url = new URL(HUBSPOT_AUTH_URL);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("scope", "crm.objects.contacts.read crm.lists.read");
  url.searchParams.set(
    "optional_scope",
    "crm.objects.owners.read crm.objects.leads.read"
  );
  url.searchParams.set("state", state);
  return url.toString();
}

export async function buildWorkspaceHubSpotAuthUrl(
  workspaceId: string,
  state: string,
  requestOrigin?: string
): Promise<{ authUrl: string; redirectUri: string }> {
  const cfg = await resolveWorkspaceHubSpotConfig(workspaceId, requestOrigin);
  return {
    authUrl: buildHubSpotAuthUrl(state, requestOrigin, cfg.clientId),
    redirectUri: cfg.redirectUri,
  };
}

export async function exchangeHubSpotCode(params: {
  workspaceId?: string;
  code: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  accountLabel: string | null;
}> {
  const { clientId, clientSecret } = params.workspaceId
    ? await resolveWorkspaceHubSpotConfig(params.workspaceId)
    : resolveHubSpotConfig();

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const res = await fetch(HUBSPOT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      `HubSpot token exchange failed (HTTP ${res.status}).`
    );
  }

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      "HubSpot did not return an access token."
    );
  }

  let accountLabel: string | null = null;
  try {
    const infoRes = await fetch(
      `${HUBSPOT_API_BASE}/oauth/v1/access-tokens/${encodeURIComponent(data.access_token)}`
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as {
        hub_domain?: string;
        hub_id?: number;
        user?: string;
      };
      accountLabel =
        info.hub_domain ||
        (info.hub_id ? `Portal ${info.hub_id}` : info.user || null);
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
    accountLabel,
  };
}

export async function revokeHubSpotConnectionTokens(
  workspaceId: string
): Promise<void> {
  const conn = await getCrmConnection(workspaceId, "hubspot");
  if (!conn?.encryptedRefreshToken) return;
  try {
    const refreshToken = decryptCrmToken(conn.encryptedRefreshToken);
    if (!refreshToken) return;
    await fetch(
      `${HUBSPOT_API_BASE}/oauth/v1/refresh-tokens/${encodeURIComponent(
        refreshToken
      )}`,
      { method: "DELETE" }
    );
  } catch {
    // Best-effort revocation; local workspace cleanup always proceeds
  }
}

async function getValidHubSpotAccessToken(workspaceId: string): Promise<string> {
  const conn = await getCrmConnection(workspaceId, "hubspot");
  if (!conn || conn.status !== "connected") {
    throw new CrmServiceError(
      400,
      "not_connected",
      "HubSpot is not connected for this workspace."
    );
  }

  const expiresSoon =
    conn.accessTokenExpiresAt &&
    conn.accessTokenExpiresAt.getTime() < Date.now() + 60_000;

  if (!expiresSoon) {
    return decryptCrmToken(conn.encryptedAccessToken);
  }

  if (!conn.encryptedRefreshToken) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "HubSpot token expired. Please reconnect HubSpot."
    );
  }

  const { clientId, clientSecret } = await resolveWorkspaceHubSpotConfig(
    workspaceId
  );
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: decryptCrmToken(conn.encryptedRefreshToken),
  });
  const res = await fetch(HUBSPOT_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "Failed to refresh HubSpot token. Please reconnect."
    );
  }
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    throw new CrmServiceError(
      401,
      "token_expired",
      "HubSpot refresh returned no token."
    );
  }

  await upsertCrmConnection({
    workspaceId,
    provider: "hubspot",
    accessToken: data.access_token,
    refreshToken:
      data.refresh_token ?? decryptCrmToken(conn.encryptedRefreshToken),
    accessTokenExpiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
    accountLabel: conn.accountLabel,
    connectedByUserId: conn.connectedByUserId,
  });

  return data.access_token;
}

export async function listHubSpotContactLists(
  workspaceId: string
): Promise<CrmContactList[]> {
  const token = await getValidHubSpotAccessToken(workspaceId);
  const lists: CrmContactList[] = [
    {
      id: "all_contacts",
      provider: "hubspot",
      name: "All HubSpot Contacts",
      estimatedCount: null,
      listType: "ALL",
    },
  ];

  const res = await fetch(`${HUBSPOT_API_BASE}/crm/v3/lists/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ count: 50, offset: 0 }),
  });

  if (res.ok) {
    const data = (await res.json()) as {
      lists?: Array<{
        listId?: string;
        name?: string;
        processingType?: string;
        additionalProperties?: { hs_list_size?: string };
      }>;
    };
    for (const item of data.lists ?? []) {
      if (!item.listId) continue;
      const sizeRaw = Number(item.additionalProperties?.hs_list_size ?? "");
      lists.push({
        id: String(item.listId),
        provider: "hubspot",
        name: item.name || `List ${item.listId}`,
        estimatedCount: Number.isFinite(sizeRaw) ? sizeRaw : null,
        listType: item.processingType || "LIST",
      });
    }
  }

  return lists;
}

async function countHubSpotSearchTotal(
  token: string,
  filterGroups: Array<{
    filters: Array<{ propertyName: string; operator: string; value?: string }>;
  }>
): Promise<number | null> {
  try {
    const res = await fetch(
      `${HUBSPOT_API_BASE}/crm/v3/objects/contacts/search`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ filterGroups, limit: 1, properties: ["email"] }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { total?: number };
    return typeof data.total === "number" ? data.total : null;
  } catch {
    return null;
  }
}

/**
 * Discovers HubSpot Reports (Sales Reps / Owners with exact counts + Lists/Segments)
 * without pulling lead rows into ADX.
 */
export async function listHubSpotReports(
  workspaceId: string
): Promise<CrmReportDescriptor[]> {
  const token = await getValidHubSpotAccessToken(workspaceId);
  const reports: CrmReportDescriptor[] = [];

  // 1. Total contacts overview count
  const totalContacts = await countHubSpotSearchTotal(token, []);
  reports.push({
    reportId: "all_contacts",
    provider: "hubspot",
    reportName: "All HubSpot Contacts",
    reportType: "all",
    leadCount: totalContacts,
    subtitle: "Complete CRM contacts directory",
  });

  // 2. Sales Reps / Owners breakdown (Rep 1, Rep 2, ...)
  try {
    const ownersRes = await fetch(
      `${HUBSPOT_API_BASE}/crm/v3/owners?limit=100`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (ownersRes.ok) {
      const ownersData = (await ownersRes.json()) as {
        results?: Array<{
          id?: string;
          email?: string;
          firstName?: string;
          lastName?: string;
        }>;
      };
      const owners = (ownersData.results ?? []).filter((o) => Boolean(o.id));
      const counted = await Promise.all(
        owners.slice(0, 30).map(async (owner) => {
          const ownerId = String(owner.id);
          const fullName = [owner.firstName, owner.lastName]
            .filter(Boolean)
            .join(" ")
            .trim();
          const label = fullName || owner.email || `Rep ${ownerId}`;
          const total = await countHubSpotSearchTotal(token, [
            {
              filters: [
                {
                  propertyName: "hubspot_owner_id",
                  operator: "EQ",
                  value: ownerId,
                },
              ],
            },
          ]);
          return {
            reportId: `owner:${ownerId}`,
            provider: "hubspot" as const,
            reportName: label,
            reportType: "owner_rep" as const,
            leadCount: total,
            subtitle: owner.email
              ? `Sales Rep · ${owner.email}`
              : `Owner ID: ${ownerId}`,
          };
        })
      );
      for (const item of counted) {
        reports.push(item);
      }

      const unassignedCount = await countHubSpotSearchTotal(token, [
        {
          filters: [
            { propertyName: "hubspot_owner_id", operator: "NOT_HAS_PROPERTY" },
          ],
        },
      ]);
      if (typeof unassignedCount === "number" && unassignedCount > 0) {
        reports.push({
          reportId: "owner:unassigned",
          provider: "hubspot",
          reportName: "Unassigned Leads",
          reportType: "owner_rep",
          leadCount: unassignedCount,
          subtitle: "Contacts with no assigned Sales Rep",
        });
      }
    }
  } catch {
    // Non-fatal if crm.objects.owners.read wasn't approved on legacy app
  }

  // 3. HubSpot Lists & Segments
  try {
    const res = await fetch(`${HUBSPOT_API_BASE}/crm/v3/lists/search`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ count: 50, offset: 0 }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        lists?: Array<{
          listId?: string;
          name?: string;
          processingType?: string;
          additionalProperties?: { hs_list_size?: string };
        }>;
      };
      for (const item of data.lists ?? []) {
        if (!item.listId) continue;
        const sizeRaw = Number(item.additionalProperties?.hs_list_size ?? "");
        reports.push({
          reportId: `list:${item.listId}`,
          provider: "hubspot",
          reportName: item.name || `List ${item.listId}`,
          reportType: "list",
          leadCount: Number.isFinite(sizeRaw) ? sizeRaw : null,
          subtitle: `HubSpot ${item.processingType || "Segment"}`,
        });
      }
    }
  } catch {
    // Ignore optional lists error
  }

  return reports;
}

const HUBSPOT_FALLBACK_PROPERTIES: CrmFieldDefinition[] = [
  { key: "firstname", label: "First Name", type: "string" },
  { key: "lastname", label: "Last Name", type: "string" },
  { key: "email", label: "Email", type: "string" },
  { key: "phone", label: "Phone Number", type: "string" },
  { key: "mobilephone", label: "Mobile Phone", type: "string" },
  { key: "company", label: "Company", type: "string" },
  { key: "jobtitle", label: "Job Title", type: "string" },
  { key: "hs_lead_status", label: "Lead Status", type: "enumeration" },
  { key: "lifecyclestage", label: "Lifecycle Stage", type: "enumeration" },
  { key: "hubspot_owner_id", label: "Owner / Sales Rep ID", type: "string" },
  { key: "city", label: "City", type: "string" },
  { key: "state", label: "State / Region", type: "string" },
  { key: "country", label: "Country", type: "string" },
  { key: "website", label: "Website", type: "string" },
  { key: "createdate", label: "Create Date", type: "datetime" },
];

async function fetchHubSpotContactFieldCatalog(
  token: string
): Promise<CrmFieldDefinition[]> {
  try {
    const res = await fetch(
      `${HUBSPOT_API_BASE}/crm/v3/properties/contacts`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return HUBSPOT_FALLBACK_PROPERTIES;
    const data = (await res.json()) as {
      results?: Array<{
        name?: string;
        label?: string;
        type?: string;
        hidden?: boolean;
        archived?: boolean;
      }>;
    };
    const fields: CrmFieldDefinition[] = [];
    for (const p of data.results ?? []) {
      if (!p.name || p.archived || p.hidden) continue;
      if (p.name.startsWith("hs_calculated_") || p.name.startsWith("hs_merged_")) {
        continue;
      }
      fields.push({
        key: p.name,
        label: p.label || p.name,
        type: p.type,
      });
    }
    return fields.length > 0 ? fields : HUBSPOT_FALLBACK_PROPERTIES;
  } catch {
    return HUBSPOT_FALLBACK_PROPERTIES;
  }
}

function normalizeHubSpotContactRow(
  row: { id?: string; properties?: Record<string, string | null | undefined> },
  ownerNameMap: Map<string, string>
): RawImportedCrmLead {
  const props = row.properties ?? {};
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v !== null && v !== undefined && String(v).trim() !== "") {
      fields[k] = String(v).trim();
    }
  }
  if (fields.hubspot_owner_id && ownerNameMap.has(fields.hubspot_owner_id)) {
    fields.hubspot_owner_name = ownerNameMap.get(fields.hubspot_owner_id)!;
  }
  const fullName = [fields.firstname, fields.lastname]
    .filter(Boolean)
    .join(" ")
    .trim();
  if (fullName && !fields.full_name) {
    fields.full_name = fullName;
  }

  const cleanId = String(row.id || fields.email || fields.phone || "").trim();
  if (cleanId && !fields.hs_object_id) {
    fields.hs_object_id = cleanId;
  }

  return {
    externalLeadId: cleanId,
    email: fields.email || null,
    displayName:
      fullName || fields.email || fields.company || (cleanId ? `Lead ${cleanId}` : null),
    fields,
  };
}

/**
 * Selectively imports ONLY the leads belonging to the requested HubSpot report
 * (Sales Rep `owner:<id>`, Segment `list:<id>`, or `all_contacts`) with ALL fields.
 */
export async function fetchHubSpotReportLeads(
  workspaceId: string,
  reportId: string,
  maxLeads = 2000
): Promise<{
  leads: RawImportedCrmLead[];
  availableFields: CrmFieldDefinition[];
}> {
  const token = await getValidHubSpotAccessToken(workspaceId);
  const catalog = await fetchHubSpotContactFieldCatalog(token);

  // Build owner lookup map so hubspot_owner_id displays human rep name too
  const ownerNameMap = new Map<string, string>();
  try {
    const oRes = await fetch(`${HUBSPOT_API_BASE}/crm/v3/owners?limit=100`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (oRes.ok) {
      const oData = (await oRes.json()) as {
        results?: Array<{
          id?: string;
          email?: string;
          firstName?: string;
          lastName?: string;
        }>;
      };
      for (const o of oData.results ?? []) {
        if (!o.id) continue;
        const name =
          [o.firstName, o.lastName].filter(Boolean).join(" ").trim() ||
          o.email ||
          String(o.id);
        ownerNameMap.set(String(o.id), name);
      }
    }
  } catch {
    // ignore optional owner map error
  }

  // Request top priority + discovered properties (HubSpot URL/body handles ~120 props cleanly)
  const prioritizedKeys = [
    "firstname",
    "lastname",
    "email",
    "phone",
    "mobilephone",
    "company",
    "jobtitle",
    "hs_lead_status",
    "lifecyclestage",
    "hubspot_owner_id",
    "city",
    "state",
    "country",
    "website",
    "createdate",
  ];
  const propNames = Array.from(
    new Set([...prioritizedKeys, ...catalog.map((f) => f.key)])
  ).slice(0, 120);

  const leads: RawImportedCrmLead[] = [];

  if (reportId.startsWith("owner:")) {
    const ownerId = reportId.slice("owner:".length);
    const filterGroups =
      ownerId === "unassigned"
        ? [
            {
              filters: [
                {
                  propertyName: "hubspot_owner_id",
                  operator: "NOT_HAS_PROPERTY",
                },
              ],
            },
          ]
        : [
            {
              filters: [
                {
                  propertyName: "hubspot_owner_id",
                  operator: "EQ",
                  value: ownerId,
                },
              ],
            },
          ];

    let after: string | undefined;
    while (leads.length < maxLeads) {
      const res = await fetch(
        `${HUBSPOT_API_BASE}/crm/v3/objects/contacts/search`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            filterGroups,
            properties: propNames,
            limit: 100,
            ...(after ? { after } : {}),
          }),
        }
      );
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `HubSpot report fetch failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        results?: Array<{ id?: string; properties?: Record<string, string | null> }>;
        paging?: { next?: { after?: string } };
      };
      for (const row of data.results ?? []) {
        leads.push(normalizeHubSpotContactRow(row, ownerNameMap));
      }
      after = data.paging?.next?.after;
      if (!after || (data.results ?? []).length === 0) break;
    }
  } else if (reportId === "all_contacts") {
    let after: string | undefined;
    while (leads.length < maxLeads) {
      const url = new URL(`${HUBSPOT_API_BASE}/crm/v3/objects/contacts`);
      url.searchParams.set("limit", "100");
      url.searchParams.set("properties", propNames.slice(0, 60).join(","));
      if (after) url.searchParams.set("after", after);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `HubSpot contacts fetch failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        results?: Array<{ id?: string; properties?: Record<string, string | null> }>;
        paging?: { next?: { after?: string } };
      };
      for (const row of data.results ?? []) {
        leads.push(normalizeHubSpotContactRow(row, ownerNameMap));
      }
      after = data.paging?.next?.after;
      if (!after || (data.results ?? []).length === 0) break;
    }
  } else {
    const cleanListId = reportId.startsWith("list:")
      ? reportId.slice("list:".length)
      : reportId;
    const recordIds: string[] = [];
    let after: string | undefined;
    while (recordIds.length < maxLeads) {
      const url = new URL(
        `${HUBSPOT_API_BASE}/crm/v3/lists/${encodeURIComponent(
          cleanListId
        )}/memberships`
      );
      url.searchParams.set("limit", "100");
      if (after) url.searchParams.set("after", after);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `HubSpot list fetch failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        results?: Array<{ recordId?: string }>;
        paging?: { next?: { after?: string } };
      };
      for (const row of data.results ?? []) {
        if (row.recordId) recordIds.push(String(row.recordId));
      }
      after = data.paging?.next?.after;
      if (!after || (data.results ?? []).length === 0) break;
    }

    for (let i = 0; i < recordIds.length; i += 100) {
      const chunk = recordIds.slice(i, i + 100);
      const res = await fetch(
        `${HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/read`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            properties: propNames,
            inputs: chunk.map((id) => ({ id })),
          }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        results?: Array<{ id?: string; properties?: Record<string, string | null> }>;
      };
      for (const row of data.results ?? []) {
        leads.push(normalizeHubSpotContactRow(row, ownerNameMap));
      }
    }
  }

  // Enrich field catalog with sample values and derived full_name / hubspot_owner_name
  const sampleMap = new Map<string, string>();
  for (const lead of leads) {
    for (const [k, v] of Object.entries(lead.fields)) {
      if (!sampleMap.has(k) && v) sampleMap.set(k, v);
    }
  }

  const extraFields: CrmFieldDefinition[] = [
    { key: "full_name", label: "Full Name", type: "string" },
    { key: "hubspot_owner_name", label: "Sales Rep Name", type: "string" },
  ];
  const mergedMap = new Map<string, CrmFieldDefinition>();
  for (const f of [...extraFields, ...catalog]) {
    if (!mergedMap.has(f.key)) {
      mergedMap.set(f.key, {
        ...f,
        sampleValue: sampleMap.get(f.key),
      });
    }
  }
  for (const [k, sample] of sampleMap.entries()) {
    if (!mergedMap.has(k)) {
      mergedMap.set(k, { key: k, label: k, type: "string", sampleValue: sample });
    }
  }

  // Put fields that actually have values at the top for effortless selection
  const availableFields = Array.from(mergedMap.values()).sort((a, b) => {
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
 * Fetches contact email addresses strictly in memory for immediate SHA-256 hashing.
 */
export async function fetchHubSpotListEmailsInMemory(
  workspaceId: string,
  listId: string,
  maxContacts = 5000
): Promise<string[]> {
  const token = await getValidHubSpotAccessToken(workspaceId);
  const emails: string[] = [];

  if (listId === "all_contacts") {
    let after: string | undefined;
    while (emails.length < maxContacts) {
      const url = new URL(`${HUBSPOT_API_BASE}/crm/v3/objects/contacts`);
      url.searchParams.set("limit", "100");
      url.searchParams.set("properties", "email");
      if (after) url.searchParams.set("after", after);

      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new CrmServiceError(
          502,
          "provider_rejected",
          `HubSpot contacts fetch failed (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        results?: Array<{ properties?: { email?: string } }>;
        paging?: { next?: { after?: string } };
      };
      for (const row of data.results ?? []) {
        if (row.properties?.email) {
          emails.push(row.properties.email);
        }
      }
      after = data.paging?.next?.after;
      if (!after || (data.results ?? []).length === 0) break;
    }
    return emails.slice(0, maxContacts);
  }

  const recordIds: string[] = [];
  let after: string | undefined;
  while (recordIds.length < maxContacts) {
    const url = new URL(
      `${HUBSPOT_API_BASE}/crm/v3/lists/${encodeURIComponent(listId)}/memberships`
    );
    url.searchParams.set("limit", "100");
    if (after) url.searchParams.set("after", after);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new CrmServiceError(
        502,
        "provider_rejected",
        `HubSpot list membership fetch failed (HTTP ${res.status}).`
      );
    }
    const data = (await res.json()) as {
      results?: Array<{ recordId?: string }>;
      paging?: { next?: { after?: string } };
    };
    for (const row of data.results ?? []) {
      if (row.recordId) recordIds.push(String(row.recordId));
    }
    after = data.paging?.next?.after;
    if (!after || (data.results ?? []).length === 0) break;
  }

  for (let i = 0; i < recordIds.length; i += 100) {
    const chunk = recordIds.slice(i, i + 100);
    const res = await fetch(
      `${HUBSPOT_API_BASE}/crm/v3/objects/contacts/batch/read`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          properties: ["email"],
          inputs: chunk.map((id) => ({ id })),
        }),
      }
    );
    if (!res.ok) continue;
    const data = (await res.json()) as {
      results?: Array<{ properties?: { email?: string } }>;
    };
    for (const row of data.results ?? []) {
      if (row.properties?.email) {
        emails.push(row.properties.email);
      }
    }
  }

  return emails.slice(0, maxContacts);
}
