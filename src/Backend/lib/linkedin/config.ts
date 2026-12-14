import { getPublicAppOrigin } from "@/Backend/Config/env";

export type LinkedInAppKey = "ads" | "community" | "member";

export interface LinkedInAppConfig {
  appKey: LinkedInAppKey;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  apiVersion: string;
}

const DEFAULT_ADS_SCOPES = "r_ads rw_ads r_ads_reporting";
const DEFAULT_COMMUNITY_SCOPES =
  "rw_organization_admin r_organization_social r_organization_social_feed w_organization_social w_organization_social_feed";
const DEFAULT_MEMBER_SCOPES = "openid profile w_member_social";
const PLACEHOLDER_VALUE =
  /^(?:your[_\s-].*|replace[_\s-].*|placeholder.*|<.+>)$/i;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  if (PLACEHOLDER_VALUE.test(value)) {
    throw new Error(`Replace placeholder value for environment variable: ${name}`);
  }
  return value;
}

function resolveLinkedInRedirectUri(
  envName: string,
  callbackPath: string,
  requestOrigin?: string
): string {
  const configured = process.env[envName]?.trim();
  if (configured && !PLACEHOLDER_VALUE.test(configured)) {
    const isConfiguredLocal =
      configured.includes("localhost") || configured.includes("127.0.0.1");
    if (
      isConfiguredLocal &&
      requestOrigin &&
      !requestOrigin.includes("localhost") &&
      !requestOrigin.includes("127.0.0.1")
    ) {
      return `${getPublicAppOrigin(requestOrigin)}${callbackPath}`;
    }
    return configured;
  }
  if (requestOrigin) {
    return `${getPublicAppOrigin(requestOrigin)}${callbackPath}`;
  }
  return requireEnv(envName);
}

/**
 * Returns per-app LinkedIn OAuth & API configuration from environment variables.
 * Supports "ads" (Advertising API), "community" (Community Management API), and "member".
 */
export function getLinkedInAppConfig(
  appKey: LinkedInAppKey = "ads",
  requestOrigin?: string
): LinkedInAppConfig {
  if (appKey === "ads") {
    return {
      appKey: "ads",
      clientId: requireEnv("LINKEDIN_ADS_CLIENT_ID"),
      clientSecret: requireEnv("LINKEDIN_ADS_CLIENT_SECRET"),
      redirectUri: resolveLinkedInRedirectUri(
        "LINKEDIN_ADS_REDIRECT_URI",
        "/v1/auth/linkedin/callback",
        requestOrigin
      ),
      scopes: process.env.LINKEDIN_ADS_SCOPES?.trim() || DEFAULT_ADS_SCOPES,
      apiVersion: process.env.LINKEDIN_API_VERSION?.trim() || "",
    };
  }

  if (appKey === "community") {
    return {
      appKey: "community",
      clientId: requireEnv("LINKEDIN_COMMUNITY_CLIENT_ID"),
      clientSecret: requireEnv("LINKEDIN_COMMUNITY_CLIENT_SECRET"),
      redirectUri: resolveLinkedInRedirectUri(
        "LINKEDIN_COMMUNITY_REDIRECT_URI",
        "/v1/auth/linkedin/community/callback",
        requestOrigin
      ),
      scopes:
        process.env.LINKEDIN_COMMUNITY_SCOPES?.trim() ||
        DEFAULT_COMMUNITY_SCOPES,
      apiVersion: process.env.LINKEDIN_API_VERSION?.trim() || "",
    };
  }

  if (appKey === "member") {
    return {
      appKey: "member",
      clientId:
        process.env.LINKEDIN_MEMBER_CLIENT_ID?.trim() ||
        requireEnv("LINKEDIN_ADS_CLIENT_ID"),
      clientSecret:
        process.env.LINKEDIN_MEMBER_CLIENT_SECRET?.trim() ||
        requireEnv("LINKEDIN_ADS_CLIENT_SECRET"),
      redirectUri: resolveLinkedInRedirectUri(
        "LINKEDIN_MEMBER_REDIRECT_URI",
        "/v1/auth/linkedin/member/callback",
        requestOrigin
      ),
      scopes:
        process.env.LINKEDIN_MEMBER_SCOPES?.trim() || DEFAULT_MEMBER_SCOPES,
      apiVersion: process.env.LINKEDIN_API_VERSION?.trim() || "",
    };
  }

  throw new Error(`Unsupported LinkedIn app key: ${String(appKey)}`);
}

/**
 * Whether personal profile ("member") posting is enabled (defaults to false).
 */
export function isLinkedInMemberEnabled(): boolean {
  return process.env.LINKEDIN_MEMBER_ENABLED?.trim().toLowerCase() === "true";
}

/**
 * Whether developer-only diagnostics (API usage counter, raw URNs) are visible in UI.
 */
export function isLinkedInDevInfoEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_DEV_INFO?.trim().toLowerCase() === "true" ||
    process.env.LINKEDIN_DEV_INFO?.trim().toLowerCase() === "true"
  );
}

/**
 * Ensures LINKEDIN_API_VERSION (YYYYMM) is configured before making REST API calls.
 */
export function requireLinkedInApiVersion(config: LinkedInAppConfig): string {
  if (!config.apiVersion || !/^\d{6}$/.test(config.apiVersion)) {
    throw new Error(
      "Missing or invalid LINKEDIN_API_VERSION (expected YYYYMM format, e.g. 202501)."
    );
  }
  return config.apiVersion;
}
