import { getPublicAppOrigin } from "@/Backend/Config/env";
import {
  decryptCrmToken,
  getCrmConnection,
  upsertCrmConnection,
} from "./crm.store";
import { CrmServiceError, type CrmContactList } from "./crm.types";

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

export function resolveZohoConfig(requestOrigin?: string, regionRaw?: string): {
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
      "Zoho CRM OAuth credentials (ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET) are not configured on the server."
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

export function buildZohoAuthUrl(
  state: string,
  requestOrigin?: string,
  region?: string
): string {
  const cfg = resolveZohoConfig(requestOrigin, region);
  const url = new URL(`${cfg.accountsHost}/oauth/v2/auth`);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", cfg.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set(
    "scope",
    "ZohoCRM.modules.contacts.READ,ZohoCRM.modules.leads.READ,ZohoCRM.settings.custom_views.READ"
  );
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeZohoCode(params: {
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
  const cfg = resolveZohoConfig(undefined, params.region);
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

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresAt: data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null,
    apiBaseUrl: data.api_domain || cfg.apiHost,
    region: cfg.region,
    accountLabel: `Zoho CRM (${cfg.region.toUpperCase()})`,
  };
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

  const cfg = resolveZohoConfig(undefined, region);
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
    throw new CrmServiceError(401, "token_expired", "Zoho refresh returned no token.");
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
  // Ensures connection is valid before returning built-in modules + custom views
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

/**
 * Fetches Zoho CRM contact/lead emails strictly in memory for SHA-256 hashing.
 * Never logs or persists raw email addresses.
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

