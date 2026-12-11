export type LinkedInAppKey = "ads";
// TODO: Add "community" app key here when the LinkedIn Community Management API app is approved.

export interface LinkedInAppConfig {
  appKey: LinkedInAppKey;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  apiVersion: string;
}

const DEFAULT_ADS_SCOPES =
  "r_ads rw_ads r_ads_reporting rw_dmp_segments";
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

/**
 * Returns per-app LinkedIn OAuth & API configuration from environment variables.
 * Structured by appKey so additional LinkedIn apps (e.g. Community Management) can be
 * registered without rewriting the OAuth or token-storage layers.
 */
export function getLinkedInAppConfig(
  appKey: LinkedInAppKey = "ads"
): LinkedInAppConfig {
  if (appKey === "ads") {
    return {
      appKey: "ads",
      clientId: requireEnv("LINKEDIN_ADS_CLIENT_ID"),
      clientSecret: requireEnv("LINKEDIN_ADS_CLIENT_SECRET"),
      redirectUri: requireEnv("LINKEDIN_ADS_REDIRECT_URI"),
      scopes: process.env.LINKEDIN_ADS_SCOPES?.trim() || DEFAULT_ADS_SCOPES,
      apiVersion: process.env.LINKEDIN_API_VERSION?.trim() || "",
    };
  }

  throw new Error(`Unsupported LinkedIn app key: ${String(appKey)}`);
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
