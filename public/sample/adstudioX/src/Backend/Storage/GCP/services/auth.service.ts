import { Storage } from "@google-cloud/storage";
import {
  GCS_REQUEST_TIMEOUT_MS,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
} from "../config/constants";
import type { GcpSecretCredentials } from "../types/gcp.types";
import { GcpConnectorError } from "../utils/errors";
import { getAuthenticatedStorageOrg } from "../../shared/auth.middleware";
import { consumeRateLimitToken } from "../../shared/rateLimit.middleware";
import type { SharedAuthOrgContext } from "../../shared/types";

export async function requireAuthenticatedOrg(): Promise<SharedAuthOrgContext> {
  const org = await getAuthenticatedStorageOrg();
  if (!org) {
    throw new GcpConnectorError(
      "PERMISSION_DENIED",
      401,
      "Authentication required. Please sign in to manage GCP storage connectors."
    );
  }
  return org;
}

export function enforceGcpRateLimit(
  orgId: string,
  routeKey: "connect" | "test"
): void {
  const { allowed } = consumeRateLimitToken({
    key: `gcp:${orgId}:${routeKey}`,
    maxRequests: RATE_LIMIT_MAX_REQUESTS,
    windowMs: RATE_LIMIT_WINDOW_MS,
  });

  if (!allowed) {
    throw new GcpConnectorError(
      "RATE_LIMITED",
      429,
      "Too many GCP verification requests. Wait a minute before trying again."
    );
  }
}

function parsePlatformServiceAccountEnv(): {
  client_email: string;
  private_key: string;
} | null {
  const rawJson = process.env.GCP_PLATFORM_SERVICE_ACCOUNT_KEY?.trim();
  if (rawJson) {
    try {
      const jsonText = rawJson.startsWith("{")
        ? rawJson
        : Buffer.from(rawJson, "base64").toString("utf8");
      const parsed = JSON.parse(jsonText) as {
        client_email?: unknown;
        private_key?: unknown;
      };
      if (
        typeof parsed.client_email === "string" &&
        typeof parsed.private_key === "string"
      ) {
        return {
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      throw new GcpConnectorError(
        "INVALID_KEY",
        500,
        "Platform GCP_PLATFORM_SERVICE_ACCOUNT_KEY configuration is invalid."
      );
    }
  }

  const email = process.env.GCP_PLATFORM_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GCP_PLATFORM_PRIVATE_KEY?.trim();
  if (email && privateKey) {
    return {
      client_email: email,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }

  return null;
}

/**
 * Creates a Google Cloud Storage client in memory from either platform credentials
 * (Grant Access mode) or customer service account JSON key material.
 */
export function createGcsStorageClient(
  credentials: GcpSecretCredentials
): Storage {
  if (credentials.authMethod === "service_account_key") {
    return new Storage({
      projectId: credentials.projectId,
      credentials: {
        client_email: credentials.clientEmail,
        private_key: credentials.privateKey.replace(/\\n/g, "\n"),
      },
      retryOptions: {
        autoRetry: false,
      },
    });
  }

  const platformCreds = parsePlatformServiceAccountEnv();
  return new Storage({
    projectId: credentials.projectId,
    ...(platformCreds ? { credentials: platformCreds } : {}),
    retryOptions: {
      autoRetry: false,
    },
  });
}

export function withGcsTimeout<T>(promise: Promise<T>, ms: number = GCS_REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new GcpConnectorError(
          "TIMEOUT",
          504,
          "Timed out communicating with Google Cloud Storage."
        )
      );
    }, ms);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}
