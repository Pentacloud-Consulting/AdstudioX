import type { LinkedInAppConfig } from "./config";

export const LINKEDIN_AUTHORIZE_URL =
  "https://www.linkedin.com/oauth/v2/authorization";
export const LINKEDIN_ACCESS_TOKEN_URL =
  "https://www.linkedin.com/oauth/v2/accessToken";

// TODO: Verify exact query params / projection for your LinkedIn Advertising API access tier.
export const LINKEDIN_AD_ACCOUNTS_URL =
  "https://api.linkedin.com/rest/adAccounts?q=search";

export interface LinkedInTokenResponse {
  accessToken: string;
  expiresIn: number;
  refreshToken: string | null;
  refreshTokenExpiresIn: number | null;
  scope: string[];
}

export interface LinkedInAdAccountInput {
  accountId: string;
  urn: string;
  name: string;
  status: string;
  currency: string;
}

interface RawTokenPayload {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface RawAdAccountElement {
  id?: string | number;
  urn?: string;
  reference?: string;
  name?: string;
  status?: string;
  currency?: string;
}

function parseTokenPayload(data: RawTokenPayload): LinkedInTokenResponse {
  if (!data.access_token || typeof data.expires_in !== "number") {
    throw new Error(
      data.error_description ||
        data.error ||
        "LinkedIn token response missing access_token or expires_in."
    );
  }

  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in,
    refreshToken: data.refresh_token || null,
    refreshTokenExpiresIn:
      typeof data.refresh_token_expires_in === "number"
        ? data.refresh_token_expires_in
        : null,
    scope: data.scope
      ? data.scope
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  };
}

/**
 * Builds the LinkedIn OAuth 2.0 authorization URL.
 */
export function buildLinkedInAuthorizationUrl(
  config: LinkedInAppConfig,
  state: string
): string {
  const url = new URL(LINKEDIN_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", config.scopes);
  return url.toString();
}

/**
 * Exchanges an authorization code for access and optional refresh tokens.
 */
export async function exchangeCodeForToken(
  config: LinkedInAppConfig,
  code: string
): Promise<LinkedInTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  });

  const res = await fetch(LINKEDIN_ACCESS_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as RawTokenPayload;
  if (!res.ok) {
    console.error(`[linkedin-ads] token_exchange_failed: status=${res.status}`);
    throw new Error(
      data.error_description ||
        data.error ||
        `LinkedIn token exchange failed with HTTP ${res.status}.`
    );
  }

  return parseTokenPayload(data);
}

/**
 * Refreshes an expired or aging LinkedIn OAuth access token using grant_type=refresh_token.
 */
export async function refreshAccessToken(
  config: LinkedInAppConfig,
  refreshToken: string
): Promise<LinkedInTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  });

  const res = await fetch(LINKEDIN_ACCESS_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as RawTokenPayload;
  if (!res.ok) {
    throw new Error(
      data.error_description ||
        data.error ||
        `LinkedIn token refresh failed with HTTP ${res.status}.`
    );
  }

  return parseTokenPayload(data);
}

/**
 * Discovers LinkedIn ad accounts accessible to the given OAuth access token.
 */
export async function getAdAccounts(
  accessToken: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || ""
): Promise<LinkedInAdAccountInput[]> {
  if (!apiVersion || !/^\d{6}$/.test(apiVersion)) {
    throw new Error(
      "Missing or invalid LINKEDIN_API_VERSION (expected YYYYMM format)."
    );
  }

  const res = await fetch(LINKEDIN_AD_ACCOUNTS_URL, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Linkedin-Version": apiVersion,
      "X-Restli-Protocol-Version": "2.0.0",
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    let safeMessage = "unknown";
    try {
      const parsed = JSON.parse(errText) as { message?: string; code?: string };
      safeMessage = parsed.message || parsed.code || "unknown";
    } catch {
      safeMessage = errText.slice(0, 120) || "unknown";
    }
    console.error(
      `[linkedin-ads] ad_accounts_failed: status=${res.status} message=${safeMessage}`
    );
    throw new Error(
      `LinkedIn adAccounts request failed with HTTP ${res.status}: ${safeMessage}`
    );
  }

  const data = (await res.json()) as { elements?: RawAdAccountElement[] };
  const elements = Array.isArray(data.elements) ? data.elements : [];

  return elements.map((item) => {
    const accountId =
      item.id !== undefined && item.id !== null ? String(item.id) : "";
    const urn =
      item.urn ||
      (accountId ? `urn:li:sponsoredAccount:${accountId}` : "unknown");

    return {
      accountId: accountId || urn,
      urn,
      name: item.name || `Ad Account ${accountId || urn}`,
      status: item.status || "UNKNOWN",
      currency: item.currency || "USD",
    };
  });
}
