import { getMetaGraphVersion } from "@/Backend/Config/env";
import { safeLog } from "@/Backend/Security/logger";

export interface MetaGraphErrorPayload {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  error_user_title?: string;
  error_user_msg?: string;
  fbtrace_id?: string;
}

export class MetaApiError extends Error {
  readonly status: number;
  readonly code: number | null;
  readonly errorSubcode: number | null;
  readonly fbtraceId: string | null;
  readonly userTitle: string | null;
  readonly userMessage: string | null;
  readonly isAuthError: boolean;
  readonly isPermissionError: boolean;
  readonly isRateLimit: boolean;

  constructor(status: number, payload: MetaGraphErrorPayload, fallback: string) {
    const message = payload.error_user_msg || payload.message || fallback;
    super(message);
    this.name = "MetaApiError";
    this.status = status;
    this.code = typeof payload.code === "number" ? payload.code : null;
    this.errorSubcode =
      typeof payload.error_subcode === "number" ? payload.error_subcode : null;
    this.fbtraceId = payload.fbtrace_id || null;
    this.userTitle = payload.error_user_title || null;
    this.userMessage = payload.error_user_msg || null;

    this.isAuthError =
      this.code === 190 ||
      this.errorSubcode === 458 ||
      this.errorSubcode === 459 ||
      this.errorSubcode === 460 ||
      this.errorSubcode === 463 ||
      this.errorSubcode === 464 ||
      this.errorSubcode === 467;

    this.isPermissionError =
      this.code === 10 || this.code === 200 || this.code === 299;

    this.isRateLimit =
      this.code === 4 ||
      this.code === 17 ||
      this.code === 32 ||
      this.code === 613 ||
      status === 429;
  }
}

export type MetaHost = "facebook" | "facebook_video" | "instagram";

export function getMetaBaseUrl(host: MetaHost = "facebook"): string {
  const version = getMetaGraphVersion();
  if (host === "instagram") {
    return `https://graph.instagram.com/${version}`;
  }
  if (host === "facebook_video") {
    return `https://graph-video.facebook.com/${version}`;
  }
  return `https://graph.facebook.com/${version}`;
}

export async function metaGraphFetch<T>(
  pathOrFullUrl: string,
  options?: {
    host?: MetaHost;
    method?: "GET" | "POST" | "DELETE";
    query?: Record<string, string | number | boolean | undefined>;
    body?: URLSearchParams | FormData | Record<string, unknown>;
    accessToken?: string;
    timeoutMs?: number;
  }
): Promise<T> {
  const method = options?.method || "GET";
  const host = options?.host || "facebook";

  let url: URL;
  if (pathOrFullUrl.startsWith("https://")) {
    url = new URL(pathOrFullUrl);
  } else {
    const normalizedPath = pathOrFullUrl.startsWith("/")
      ? pathOrFullUrl
      : `/${pathOrFullUrl}`;
    url = new URL(`${getMetaBaseUrl(host)}${normalizedPath}`);
  }

  if (options?.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const headers: Record<string, string> = {};
  if (options?.accessToken) {
    headers["Authorization"] = `Bearer ${options.accessToken}`;
  }

  let fetchBody: BodyInit | undefined;
  if (options?.body instanceof FormData) {
    fetchBody = options.body;
  } else if (options?.body instanceof URLSearchParams) {
    fetchBody = options.body;
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  } else if (options?.body && typeof options.body === "object") {
    fetchBody = JSON.stringify(options.body);
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? 30000
  );

  try {
    const res = await fetch(url.toString(), {
      method,
      headers,
      body: fetchBody,
      signal: controller.signal,
      cache: "no-store",
    });

    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      const errPayload =
        (parsed as { error?: MetaGraphErrorPayload })?.error || {};
      safeLog("warn", "meta.graph.error", {
        endpoint: url.pathname,
        status: res.status,
        code: errPayload.code,
        subcode: errPayload.error_subcode,
        fbtraceId: errPayload.fbtrace_id,
        message: errPayload.message,
      });
      throw new MetaApiError(
        res.status,
        errPayload,
        `Meta Graph API request failed with status ${res.status}`
      );
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof MetaApiError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new MetaApiError(
        504,
        { message: "Meta Graph API request timed out." },
        "Meta Graph API request timed out."
      );
    }
    throw new MetaApiError(
      502,
      {
        message:
          err instanceof Error
            ? err.message
            : "Network error communicating with Meta Graph API.",
      },
      "Network error communicating with Meta Graph API."
    );
  } finally {
    clearTimeout(timeout);
  }
}

