import { hashEmail } from "@/Backend/lib/crypto/hash";
import { decryptSecret } from "@/Backend/Security/crypto";
import {
  linkedInStore,
  type LinkedInAudienceType,
  type LinkedInStore,
} from "./store";

export const LINKEDIN_DMP_SEGMENTS_URL =
  "https://api.linkedin.com/rest/dmpSegments";

// TODO: Verify LinkedIn's exact per-request batch limit for your LINKEDIN_API_VERSION.
export const LINKEDIN_DMP_BATCH_LIMIT = 5000;

export const DEFAULT_MAX_EMAILS_PER_REQUEST = 100;
export const DEFAULT_DMP_CHUNK_SIZE = 1000;
export const DEFAULT_MAX_EMAILS_TOTAL = 5000;
export const LINKEDIN_COMPANY_SEGMENT_TYPE = "COMPANY" as const;
export const LINKEDIN_COMPANY_POST_CREATE_DELAY_MS = 5000;
export const LINKEDIN_COMPANY_NOT_FOUND_MAX_RETRIES = 3;
export const LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS = 5000;

/**
 * Unverified DMP segment creation defaults kept in one place.
 * TODO: Verify in LinkedIn Matched Audiences docs for your LINKEDIN_API_VERSION:
 * - Whether sourcePlatform should be "DIRECT_API" or "AGENCY_API" for multi-client usage.
 * - Whether an optional "type" field (e.g. "USER" | "COMPANY") is required.
 */
export const LINKEDIN_DMP_SEGMENT_DEFAULTS = {
  sourcePlatform: "DIRECT_API" as const,
  type: undefined as string | undefined,
};

export type AudienceErrorCode =
  | "no_connection"
  | "missing_scope"
  | "ad_account_not_found"
  | "segment_not_found"
  | "unsupported_type"
  | "linkedin_rejected"
  | "rate_limited"
  | "invalid_request";

export class LinkedInAudienceError extends Error {
  readonly status: number;
  readonly code: AudienceErrorCode;

  constructor(status: number, code: AudienceErrorCode, message: string) {
    super(message);
    this.name = "LinkedInAudienceError";
    this.status = status;
    this.code = code;
  }
}

export interface AudienceBatchResult {
  batchIndex: number;
  attempted: number;
  succeeded: number;
  failed: number;
}

export interface AddUsersResult {
  batches: AudienceBatchResult[];
  totalSucceeded: number;
  totalFailed: number;
}

export interface AddUsersOptions {
  batchSize?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  notFoundRetries?: number;
  notFoundDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface DmpCompanyInput {
  companyName?: string;
  companyWebsiteDomain?: string;
  companyEmailDomain?: string;
  companyPageUrl?: string;
  organizationUrn?: string;
}

export interface LinkedInAudienceListItem {
  id: string;
  name: string;
  type: string | null;
  status: string;
  approximateSize: number | null;
  createdAt: string | null;
}

export function getDmpChunkSize(): number {
  const raw = process.env.LINKEDIN_DMP_CHUNK_SIZE?.trim();
  if (!raw) return DEFAULT_DMP_CHUNK_SIZE;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_DMP_CHUNK_SIZE;
  return Math.min(parsed, LINKEDIN_DMP_BATCH_LIMIT);
}

export function getMaxEmailsTotal(): number {
  const raw = process.env.LINKEDIN_DMP_MAX_EMAILS_TOTAL?.trim();
  if (!raw) return DEFAULT_MAX_EMAILS_TOTAL;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_MAX_EMAILS_TOTAL;
  return parsed;
}

export function normalizeCompanyInput(
  raw: DmpCompanyInput
): DmpCompanyInput | null {
  if (!raw || typeof raw !== "object") return null;
  const out: DmpCompanyInput = {};
  if (typeof raw.companyName === "string" && raw.companyName.trim()) {
    out.companyName = raw.companyName.trim();
  }
  if (
    typeof raw.companyWebsiteDomain === "string" &&
    raw.companyWebsiteDomain.trim()
  ) {
    out.companyWebsiteDomain = raw.companyWebsiteDomain.trim();
  }
  if (
    typeof raw.companyEmailDomain === "string" &&
    raw.companyEmailDomain.trim()
  ) {
    out.companyEmailDomain = raw.companyEmailDomain.trim();
  }
  if (typeof raw.companyPageUrl === "string" && raw.companyPageUrl.trim()) {
    out.companyPageUrl = raw.companyPageUrl.trim();
  }
  if (typeof raw.organizationUrn === "string" && raw.organizationUrn.trim()) {
    out.organizationUrn = raw.organizationUrn.trim();
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}

/**
 * Streams company identifiers to POST /rest/dmpSegments/{segmentId}/companies in batches.
 * TODO: Verify exact BATCH_CREATE element limit for /companies and whether a 5s delay
 * after segment creation is strictly enforced for your LINKEDIN_API_VERSION.
 */
export async function addCompaniesToAudience(
  accessToken: string,
  segmentId: string,
  companies: DmpCompanyInput[],
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  options: AddUsersOptions = {}
): Promise<AddUsersResult> {
  const batchSize = options.batchSize ?? LINKEDIN_DMP_BATCH_LIMIT;
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const notFoundRetries =
    options.notFoundRetries ?? LINKEDIN_COMPANY_NOT_FOUND_MAX_RETRIES;
  const notFoundDelayMs =
    options.notFoundDelayMs ?? LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS;
  const sleep = options.sleep ?? defaultSleep;

  const url = `${LINKEDIN_DMP_SEGMENTS_URL}/${encodeURIComponent(segmentId)}/companies`;
  const batches: AudienceBatchResult[] = [];
  let totalSucceeded = 0;
  let totalFailed = 0;

  for (let i = 0; i < companies.length; i += batchSize) {
    const chunk = companies.slice(i, i + batchSize);
    const batchIndex = Math.floor(i / batchSize);

    const payload = {
      elements: chunk.map((company) => ({
        action: "ADD",
        ...company,
      })),
    };

    let res: Response | null = null;
    let transientAttempt = 0;
    let notFoundAttempt = 0;

    while (true) {
      res = await safeLinkedInFetch(
        url,
        {
          method: "POST",
          headers: buildRestHeaders(accessToken, apiVersion, {
            "X-RestLi-Method": "BATCH_CREATE",
          }),
          body: JSON.stringify(payload),
        },
        "dmp_companies"
      );

      if (res.ok) break;

      if (res.status === 404 && notFoundAttempt < notFoundRetries) {
        notFoundAttempt += 1;
        await sleep(notFoundDelayMs);
        continue;
      }

      const isTransient = res.status === 429 || res.status >= 500;
      if (isTransient && transientAttempt < maxRetries) {
        const retryAfterSec = Number.parseInt(
          res.headers.get("retry-after") ?? "",
          10
        );
        const delayMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? retryAfterSec * 1000
            : baseDelayMs * 2 ** transientAttempt;
        transientAttempt += 1;
        await sleep(delayMs);
        continue;
      }

      break;
    }

    if (!res || !res.ok) {
      const status = res?.status ?? 502;
      const safeMsg = res ? await extractSafeLinkedInError(res) : "No response";
      console.error(
        `[linkedin-ads] dmp_companies_failed: batch=${batchIndex} status=${status} message=${safeMsg}`
      );
      throw new LinkedInAudienceError(
        status === 429 ? 429 : 502,
        status === 429 ? "rate_limited" : "linkedin_rejected",
        `LinkedIn rejected company list upload (HTTP ${status}): ${safeMsg}`
      );
    }

    const resJson = await res.json().catch(() => null);
    const { succeeded, failed } = parseBatchStatuses(resJson, chunk.length);
    batches.push({
      batchIndex,
      attempted: chunk.length,
      succeeded,
      failed,
    });
    totalSucceeded += succeeded;
    totalFailed += failed;
  }

  return { batches, totalSucceeded, totalFailed };
}

/**
 * Lists DMP segments for a sponsored ad account (read-only metadata only).
 */
export async function listAudiencesForAccount(
  accessToken: string,
  adAccountId: string | number,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || ""
): Promise<LinkedInAudienceListItem[]> {
  const accountUrn = toSponsoredAccountUrn(adAccountId);
  const url = `${LINKEDIN_DMP_SEGMENTS_URL}?q=account&account=${encodeURIComponent(accountUrn)}`;

  const res = await safeLinkedInFetch(
    url,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "dmp_list"
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-ads] dmp_list_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInAudienceError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected audience list request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    elements?: Array<{
      id?: string | number;
      name?: string;
      type?: string;
      status?: string;
      approximateMemberCount?: number;
      created?: number;
      destinations?: Array<{ status?: string }>;
    }>;
  };
  const elements = Array.isArray(data.elements) ? data.elements : [];

  return elements.map((el) => ({
    id: el.id !== undefined && el.id !== null ? String(el.id) : "",
    name: el.name || "Untitled Audience",
    type: el.type || null,
    status: el.destinations?.[0]?.status || el.status || "UNKNOWN",
    approximateSize:
      typeof el.approximateMemberCount === "number"
        ? el.approximateMemberCount
        : null,
    createdAt:
      typeof el.created === "number"
        ? new Date(el.created).toISOString()
        : null,
  }));
}

export function getMaxEmailsPerRequest(): number {
  const raw = process.env.LINKEDIN_DMP_MAX_EMAILS?.trim();
  if (!raw) return DEFAULT_MAX_EMAILS_PER_REQUEST;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_MAX_EMAILS_PER_REQUEST;
  }
  return parsed;
}

/**
 * Normalizes a numeric ad account ID or full URN into urn:li:sponsoredAccount:<id>.
 */
export function toSponsoredAccountUrn(adAccountId: string | number): string {
  const raw = String(adAccountId).trim();
  if (!raw) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "adAccountId is required."
    );
  }
  if (raw.startsWith("urn:li:sponsoredAccount:")) {
    return raw;
  }
  if (/^\d+$/.test(raw)) {
    return `urn:li:sponsoredAccount:${raw}`;
  }
  throw new LinkedInAudienceError(
    400,
    "invalid_request",
    "adAccountId must be a numeric ID or a sponsoredAccount URN."
  );
}

function buildRestHeaders(
  accessToken: string,
  apiVersion: string,
  extra?: Record<string, string>
): Record<string, string> {
  if (!apiVersion || !/^\d{6}$/.test(apiVersion)) {
    throw new LinkedInAudienceError(
      500,
      "invalid_request",
      "Missing or invalid LINKEDIN_API_VERSION (expected YYYYMM format)."
    );
  }

  return {
    Authorization: `Bearer ${accessToken}`,
    "Linkedin-Version": apiVersion,
    "X-Restli-Protocol-Version": "2.0.0",
    "Content-Type": "application/json",
    ...extra,
  };
}

async function extractSafeLinkedInError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(text) as {
      message?: string;
      error_description?: string;
      error?: string;
      code?: string;
    };
    return (
      parsed.message ||
      parsed.error_description ||
      parsed.error ||
      parsed.code ||
      `HTTP ${res.status}`
    );
  } catch {
    return text.slice(0, 140);
  }
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function safeLinkedInFetch(
  url: string,
  init: RequestInit,
  opLabel: string
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : "Network error";
    console.error(`[linkedin-ads] ${opLabel}_network_error: ${safeMsg}`);
    throw new LinkedInAudienceError(
      502,
      "linkedin_rejected",
      `LinkedIn request failed (${opLabel}): ${safeMsg}`
    );
  }
}

/**
 * Creates a LinkedIn DMP segment (Matched Audience) tied to a sponsored ad account.
 */
export async function createAudience(
  accessToken: string,
  adAccountId: string | number,
  name: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  options?: { segmentType?: string }
): Promise<{ segmentId: string }> {
  const accountUrn = toSponsoredAccountUrn(adAccountId);
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "audienceName is required."
    );
  }

  const body: Record<string, unknown> = {
    account: accountUrn,
    name: trimmedName,
    sourcePlatform: LINKEDIN_DMP_SEGMENT_DEFAULTS.sourcePlatform,
    destinations: [{ destination: "LINKEDIN" }],
  };
  const resolvedType = options?.segmentType ?? LINKEDIN_DMP_SEGMENT_DEFAULTS.type;
  if (resolvedType) {
    body.type = resolvedType;
  }

  const res = await safeLinkedInFetch(
    LINKEDIN_DMP_SEGMENTS_URL,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion),
      body: JSON.stringify(body),
    },
    "dmp_create"
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-ads] dmp_create_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInAudienceError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected audience creation (HTTP ${res.status}): ${safeMsg}`
    );
  }

  // TODO: Confirm whether LinkedIn returns the created ID in x-restli-id header or JSON body for your LINKEDIN_API_VERSION.
  const headerId = res.headers.get("x-restli-id")?.trim();
  if (headerId) {
    return { segmentId: headerId };
  }

  const data = (await res.json().catch(() => ({}))) as {
    id?: string | number;
  };
  if (data.id !== undefined && data.id !== null && String(data.id).trim()) {
    return { segmentId: String(data.id).trim() };
  }

  throw new LinkedInAudienceError(
    502,
    "linkedin_rejected",
    "LinkedIn created the audience but did not return a segment ID."
  );
}

function parseBatchStatuses(
  payload: unknown,
  attempted: number
): { succeeded: number; failed: number } {
  if (!payload || typeof payload !== "object") {
    return { succeeded: attempted, failed: 0 };
  }

  const record = payload as {
    statuses?: Record<string, { status?: number }>;
    errors?: Record<string, unknown>;
  };

  if (record.statuses && typeof record.statuses === "object") {
    const entries = Object.values(record.statuses);
    if (entries.length > 0) {
      let succeeded = 0;
      let failed = 0;
      for (const entry of entries) {
        const code = typeof entry?.status === "number" ? entry.status : 200;
        if (code >= 200 && code < 400) succeeded += 1;
        else failed += 1;
      }
      return { succeeded, failed };
    }
  }

  if (record.errors && typeof record.errors === "object") {
    const failed = Object.keys(record.errors).length;
    return {
      succeeded: Math.max(0, attempted - failed),
      failed: Math.min(attempted, failed),
    };
  }

  return { succeeded: attempted, failed: 0 };
}

/**
 * Streams SHA-256 hashed email identifiers to POST /rest/dmpSegments/{id}/users in batches.
 * Retries 429 and 5xx responses with bounded exponential backoff.
 */
export async function addUsersToAudience(
  accessToken: string,
  segmentId: string,
  hashedIds: string[],
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  options: AddUsersOptions = {}
): Promise<AddUsersResult> {
  const batchSize = options.batchSize ?? LINKEDIN_DMP_BATCH_LIMIT;
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const notFoundRetries =
    options.notFoundRetries ?? LINKEDIN_COMPANY_NOT_FOUND_MAX_RETRIES;
  const notFoundDelayMs =
    options.notFoundDelayMs ?? LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS;
  const sleep = options.sleep ?? defaultSleep;

  const url = `${LINKEDIN_DMP_SEGMENTS_URL}/${encodeURIComponent(segmentId)}/users`;
  const batches: AudienceBatchResult[] = [];
  let totalSucceeded = 0;
  let totalFailed = 0;

  for (let i = 0; i < hashedIds.length; i += batchSize) {
    const chunk = hashedIds.slice(i, i + batchSize);
    const batchIndex = Math.floor(i / batchSize);

    const payload = {
      elements: chunk.map((idValue) => ({
        action: "ADD",
        userIds: [{ idType: "SHA256_EMAIL", idValue }],
      })),
    };

    let res: Response | null = null;
    let transientAttempt = 0;
    let notFoundAttempt = 0;
    while (true) {
      res = await safeLinkedInFetch(
        url,
        {
          method: "POST",
          headers: buildRestHeaders(accessToken, apiVersion, {
            "X-RestLi-Method": "BATCH_CREATE",
          }),
          body: JSON.stringify(payload),
        },
        "dmp_users"
      );

      if (res.ok) break;

      // A just-created segment can answer 404 until LinkedIn finishes setting it up.
      if (res.status === 404 && notFoundAttempt < notFoundRetries) {
        notFoundAttempt += 1;
        await sleep(notFoundDelayMs);
        continue;
      }

      const isTransient = res.status === 429 || res.status >= 500;
      if (isTransient && transientAttempt < maxRetries) {
        const retryAfterSec = Number.parseInt(
          res.headers.get("retry-after") ?? "",
          10
        );
        const delayMs =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? retryAfterSec * 1000
            : baseDelayMs * 2 ** transientAttempt;
        transientAttempt += 1;
        await sleep(delayMs);
        continue;
      }

      break;
    }

    if (!res || !res.ok) {
      const status = res?.status ?? 502;
      const safeMsg = res ? await extractSafeLinkedInError(res) : "No response";
      console.error(
        `[linkedin-ads] dmp_users_failed: batch=${batchIndex} status=${status} message=${safeMsg}`
      );
      throw new LinkedInAudienceError(
        status === 429 ? 429 : 502,
        status === 429 ? "rate_limited" : "linkedin_rejected",
        `LinkedIn rejected audience user upload (HTTP ${status}): ${safeMsg}`
      );
    }

    const resJson = await res.json().catch(() => null);
    const { succeeded, failed } = parseBatchStatuses(resJson, chunk.length);
    batches.push({
      batchIndex,
      attempted: chunk.length,
      succeeded,
      failed,
    });
    totalSucceeded += succeeded;
    totalFailed += failed;
  }

  return { batches, totalSucceeded, totalFailed };
}

export interface SyncAudienceRequest {
  workspaceId: string;
  adAccountId: string | number;
  audienceName: string;
  emails: unknown;
  store?: LinkedInStore;
  apiVersion?: string;
  maxEmails?: number;
  addUsersOptions?: AddUsersOptions;
}

export interface SyncAudienceResponse {
  segmentId: string;
  totalInput: number;
  validHashed: number;
  skippedInvalid: number;
  batches: AudienceBatchResult[];
  totalSucceeded: number;
  totalFailed: number;
}

/**
 * Validates connection, rw_dmp_segments scope, and ad-account ownership, then
 * hashes emails in memory and syncs them to a new LinkedIn Matched Audience.
 */
export async function syncLinkedInAudienceForClient(
  params: SyncAudienceRequest
): Promise<SyncAudienceResponse> {
  const store = params.store ?? linkedInStore;
  const maxEmails = params.maxEmails ?? getMaxEmailsPerRequest();
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  if (!Array.isArray(params.emails)) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "emails must be an array of email strings."
    );
  }

  if (params.emails.length > maxEmails) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      `Too many emails in one request (max ${maxEmails}).`
    );
  }

  const connection = await store.getConnectionByWorkspace(params.workspaceId, "ads");
  if (!connection || connection.status !== "connected") {
    throw new LinkedInAudienceError(
      400,
      "no_connection",
      "No active LinkedIn Advertising connection found. Please connect LinkedIn first."
    );
  }

  if (!connection.grantedScopes.includes("rw_dmp_segments")) {
    throw new LinkedInAudienceError(
      403,
      "missing_scope",
      "Missing required rw_dmp_segments scope. Please disconnect and reconnect LinkedIn to grant Matched Audiences access."
    );
  }

  const targetUrn = toSponsoredAccountUrn(params.adAccountId);
  const ownedAccounts = await store.getAdAccountsByWorkspace(params.workspaceId);
  const ownsAccount = ownedAccounts.some(
    (acc) =>
      acc.urn === targetUrn ||
      `urn:li:sponsoredAccount:${acc.accountId}` === targetUrn
  );

  if (!ownsAccount) {
    throw new LinkedInAudienceError(
      404,
      "ad_account_not_found",
      "Ad account not found among your connected LinkedIn ad accounts. Please reconnect LinkedIn and ensure the ad account is registered in the app's Advertising API settings."
    );
  }

  const uniqueHashes = new Set<string>();
  let skippedInvalid = 0;

  for (const entry of params.emails) {
    const hashed = typeof entry === "string" ? hashEmail(entry) : null;
    if (!hashed) {
      skippedInvalid += 1;
      continue;
    }
    uniqueHashes.add(hashed);
  }

  if (uniqueHashes.size === 0) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "No valid email addresses provided."
    );
  }

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  const { segmentId } = await createAudience(
    accessToken,
    targetUrn,
    params.audienceName,
    apiVersion
  );

  const uploadResult = await addUsersToAudience(
    accessToken,
    segmentId,
    Array.from(uniqueHashes),
    apiVersion,
    params.addUsersOptions
  );

  return {
    segmentId,
    totalInput: params.emails.length,
    validHashed: uniqueHashes.size,
    skippedInvalid,
    ...uploadResult,
  };
}

async function requireConnectedAccount(
  store: LinkedInStore,
  workspaceId: string,
  adAccountId: string | number,
  requiredScope: string
) {
  const connection = await store.getConnectionByWorkspace(workspaceId, "ads");
  if (!connection || connection.status !== "connected") {
    throw new LinkedInAudienceError(
      400,
      "no_connection",
      "No active LinkedIn Advertising connection found. Please connect LinkedIn first."
    );
  }

  if (!connection.grantedScopes.includes(requiredScope)) {
    throw new LinkedInAudienceError(
      403,
      "missing_scope",
      `Missing required ${requiredScope} scope. Please disconnect and reconnect LinkedIn to grant audience access.`
    );
  }

  const targetUrn = toSponsoredAccountUrn(adAccountId);
  const ownedAccounts = await store.getAdAccountsByWorkspace(workspaceId);
  const ownsAccount = ownedAccounts.some(
    (acc) =>
      acc.urn === targetUrn ||
      `urn:li:sponsoredAccount:${acc.accountId}` === targetUrn
  );

  if (!ownsAccount) {
    throw new LinkedInAudienceError(
      404,
      "ad_account_not_found",
      "Ad account not found among your connected LinkedIn ad accounts. Please reconnect LinkedIn and ensure the ad account is registered in the app's Advertising API settings."
    );
  }

  return { connection, targetUrn };
}

export async function createAudienceForClient(params: {
  workspaceId: string;
  adAccountId: string | number;
  audienceName: string;
  audienceType: string;
  store?: LinkedInStore;
  apiVersion?: string;
}): Promise<{ segmentId: string }> {
  if (
    params.audienceType !== "contact_list" &&
    params.audienceType !== "company_list"
  ) {
    throw new LinkedInAudienceError(
      400,
      "unsupported_type",
      `Unsupported audience type: ${params.audienceType}`
    );
  }

  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireConnectedAccount(
    store,
    params.workspaceId,
    params.adAccountId,
    "rw_dmp_segments"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  const { segmentId } = await createAudience(
    accessToken,
    targetUrn,
    params.audienceName,
    apiVersion,
    params.audienceType === "company_list"
      ? { segmentType: LINKEDIN_COMPANY_SEGMENT_TYPE }
      : undefined
  );

  await store.saveAudienceMetadata({
    segmentId,
    workspaceId: params.workspaceId,
    adAccountId: targetUrn,
    audienceType: params.audienceType as LinkedInAudienceType,
    name: params.audienceName.trim(),
  });

  return { segmentId };
}

export interface ChunkUploadResult {
  received: number;
  valid: number;
  skippedInvalid: number;
  succeeded: number;
  failed: number;
}

export async function addUsersChunkForClient(params: {
  workspaceId: string;
  adAccountId: string | number;
  segmentId: string;
  emails: unknown;
  store?: LinkedInStore;
  apiVersion?: string;
  chunkSize?: number;
  maxTotal?: number;
  addUsersOptions?: AddUsersOptions;
}): Promise<ChunkUploadResult> {
  const store = params.store ?? linkedInStore;
  const chunkSize = Math.min(
    params.chunkSize ?? getDmpChunkSize(),
    LINKEDIN_DMP_BATCH_LIMIT
  );
  const maxTotal = params.maxTotal ?? getMaxEmailsTotal();
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  if (!Array.isArray(params.emails)) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "emails must be an array of strings."
    );
  }
  if (params.emails.length > chunkSize) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      `Chunk exceeds max size of ${chunkSize} emails.`
    );
  }

  const { connection, targetUrn } = await requireConnectedAccount(
    store,
    params.workspaceId,
    params.adAccountId,
    "rw_dmp_segments"
  );

  const metadata = await store.getAudienceMetadata(
    params.workspaceId,
    params.segmentId
  );
  if (
    !metadata ||
    metadata.adAccountId !== targetUrn ||
    metadata.audienceType !== "contact_list"
  ) {
    throw new LinkedInAudienceError(
      404,
      "segment_not_found",
      "Audience segment not found for this ad account."
    );
  }

  if (metadata.totalReceived + params.emails.length > maxTotal) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      `Total audience upload cap (${maxTotal}) exceeded.`
    );
  }

  const uniqueHashes = new Set<string>();
  let skippedInvalid = 0;
  for (const item of params.emails) {
    const hashed = typeof item === "string" ? hashEmail(item) : null;
    if (!hashed) {
      skippedInvalid += 1;
      continue;
    }
    uniqueHashes.add(hashed);
  }

  let succeeded = 0;
  let failed = 0;
  if (uniqueHashes.size > 0) {
    const accessToken = decryptSecret(connection.encryptedAccessToken);
    const uploadRes = await addUsersToAudience(
      accessToken,
      params.segmentId,
      Array.from(uniqueHashes),
      apiVersion,
      { batchSize: chunkSize, ...params.addUsersOptions }
    );
    succeeded = uploadRes.totalSucceeded;
    failed = uploadRes.totalFailed;
  }

  await store.incrementAudienceCounts(params.workspaceId, params.segmentId, {
    received: params.emails.length,
    valid: uniqueHashes.size,
    skippedInvalid,
    succeeded,
    failed,
  });

  return {
    received: params.emails.length,
    valid: uniqueHashes.size,
    skippedInvalid,
    succeeded,
    failed,
  };
}

export async function addCompaniesChunkForClient(params: {
  workspaceId: string;
  adAccountId: string | number;
  segmentId: string;
  companies: unknown;
  store?: LinkedInStore;
  apiVersion?: string;
  chunkSize?: number;
  maxTotal?: number;
  addCompaniesOptions?: AddUsersOptions;
}): Promise<ChunkUploadResult> {
  const store = params.store ?? linkedInStore;
  const chunkSize = Math.min(
    params.chunkSize ?? getDmpChunkSize(),
    LINKEDIN_DMP_BATCH_LIMIT
  );
  const maxTotal = params.maxTotal ?? getMaxEmailsTotal();
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  if (!Array.isArray(params.companies)) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      "companies must be an array of company objects."
    );
  }
  if (params.companies.length > chunkSize) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      `Chunk exceeds max size of ${chunkSize} companies.`
    );
  }

  const { connection, targetUrn } = await requireConnectedAccount(
    store,
    params.workspaceId,
    params.adAccountId,
    "rw_dmp_segments"
  );

  const metadata = await store.getAudienceMetadata(
    params.workspaceId,
    params.segmentId
  );
  if (
    !metadata ||
    metadata.adAccountId !== targetUrn ||
    metadata.audienceType !== "company_list"
  ) {
    throw new LinkedInAudienceError(
      404,
      "segment_not_found",
      "Company audience segment not found for this ad account."
    );
  }

  if (metadata.totalReceived + params.companies.length > maxTotal) {
    throw new LinkedInAudienceError(
      400,
      "invalid_request",
      `Total audience upload cap (${maxTotal}) exceeded.`
    );
  }

  const deduped = new Map<string, DmpCompanyInput>();
  let skippedInvalid = 0;
  for (const item of params.companies) {
    const normalized = normalizeCompanyInput(item as DmpCompanyInput);
    if (!normalized) {
      skippedInvalid += 1;
      continue;
    }
    const key = JSON.stringify(normalized).toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, normalized);
    }
  }

  let succeeded = 0;
  let failed = 0;
  if (deduped.size > 0) {
    const accessToken = decryptSecret(connection.encryptedAccessToken);
    const uploadRes = await addCompaniesToAudience(
      accessToken,
      params.segmentId,
      Array.from(deduped.values()),
      apiVersion,
      { batchSize: chunkSize, ...params.addCompaniesOptions }
    );
    succeeded = uploadRes.totalSucceeded;
    failed = uploadRes.totalFailed;
  }

  await store.incrementAudienceCounts(params.workspaceId, params.segmentId, {
    received: params.companies.length,
    valid: deduped.size,
    skippedInvalid,
    succeeded,
    failed,
  });

  return {
    received: params.companies.length,
    valid: deduped.size,
    skippedInvalid,
    succeeded,
    failed,
  };
}

export async function listAudiencesForClient(params: {
  workspaceId: string;
  adAccountId: string | number;
  store?: LinkedInStore;
  apiVersion?: string;
}): Promise<{ audiences: LinkedInAudienceListItem[] }> {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireConnectedAccount(
    store,
    params.workspaceId,
    params.adAccountId,
    "rw_dmp_segments"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  const audiences = await listAudiencesForAccount(
    accessToken,
    targetUrn,
    apiVersion
  );
  return { audiences };
}
