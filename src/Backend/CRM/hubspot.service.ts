import { getPublicAppOrigin } from "@/Backend/Config/env";
import {
  decryptCrmToken,
  getCrmConnection,
  upsertCrmConnection,
} from "./crm.store";
import { CrmServiceError, type CrmContactList } from "./crm.types";

const HUBSPOT_AUTH_URL = "https://app.hubspot.com/oauth/authorize";
const HUBSPOT_TOKEN_URL = "https://api.hubapi.com/oauth/v1/token";
const HUBSPOT_API_BASE = "https://api.hubapi.com";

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
      "HubSpot OAuth credentials (HUBSPOT_CLIENT_ID, HUBSPOT_CLIENT_SECRET) are not configured on the server."
    );
  }

  return { clientId, clientSecret, redirectUri };
}

export function buildHubSpotAuthUrl(state: string, requestOrigin?: string): string {
  const { clientId, redirectUri } = resolveHubSpotConfig(requestOrigin);
  const url = new URL(HUBSPOT_AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set(
    "scope",
    "crm.objects.contacts.read crm.lists.read"
  );
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeHubSpotCode(params: {
  code: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  accountLabel: string | null;
}> {
  const { clientId, clientSecret } = resolveHubSpotConfig();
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
      const info = (await infoRes.json()) as { hub_domain?: string; hub_id?: number };
      accountLabel = info.hub_domain || (info.hub_id ? `Portal ${info.hub_id}` : null);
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

  const { clientId, clientSecret } = resolveHubSpotConfig();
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
    throw new CrmServiceError(401, "token_expired", "HubSpot refresh returned no token.");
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

  const res = await fetch(
    `${HUBSPOT_API_BASE}/crm/v3/lists/search`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ count: 50, offset: 0 }),
    }
  );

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

/**
 * Fetches contact email addresses strictly in memory for immediate SHA-256 hashing.
 * Never logs or persists raw email addresses.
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

  // Specific HubSpot list memberships -> batch read contact emails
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

