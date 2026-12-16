import { decryptSecret } from "@/Backend/Security/crypto";
import { isLinkedInMemberEnabled } from "./config";
import { parseLinkedInCompanyVanityName } from "./mentions";
import {
  linkedInStore,
  type LinkedInStore,
  type SaveOrganizationPageInput,
} from "./store";
import { mongoCommunityUsageTracker } from "./usage";

export const LINKEDIN_ORG_ACLS_URL =
  "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&state=APPROVED";
export const LINKEDIN_ORGANIZATIONS_URL =
  "https://api.linkedin.com/rest/organizations";
export const LINKEDIN_ORGANIZATIONS_LOOKUP_URL =
  "https://api.linkedin.com/rest/organizationsLookup";
export const LINKEDIN_POSTS_URL = "https://api.linkedin.com/rest/posts";
export const LINKEDIN_IMAGES_INIT_URL =
  "https://api.linkedin.com/rest/images?action=initializeUpload";
export const LINKEDIN_IMAGES_URL = "https://api.linkedin.com/rest/images";
export const LINKEDIN_SOCIAL_ACTIONS_URL =
  "https://api.linkedin.com/rest/socialActions";
export const LINKEDIN_SOCIAL_METADATA_URL =
  "https://api.linkedin.com/rest/socialMetadata";
export const LINKEDIN_REACTIONS_URL =
  "https://api.linkedin.com/rest/reactions";
export const LINKEDIN_FOLLOWER_STATS_URL =
  "https://api.linkedin.com/rest/organizationalEntityFollowerStatistics";
export const LINKEDIN_SHARE_STATS_URL =
  "https://api.linkedin.com/rest/organizationalEntityShareStatistics";
export const LINKEDIN_USERINFO_URL = "https://api.linkedin.com/v2/userinfo";

export const LINKEDIN_POST_MAX_CHARS = 3000;
export const LINKEDIN_MULTI_IMAGE_MIN = 2;
export const LINKEDIN_MULTI_IMAGE_MAX = 20;
export const LINKEDIN_POLL_QUESTION_MAX = 140;
export const LINKEDIN_POLL_OPTION_MAX = 30;
// TODO: LinkedIn documents JPG/PNG/GIF up to 36,152,320 pixels; verify exact byte cap per API tier.
export const LINKEDIN_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
] as const;

// TODO: Native post scheduling (scheduledAt) is not supported by LinkedIn /rest/posts;
// scheduling would require our own backend scheduler/cron.
// TODO: Video and Document post uploads are left as Coming soon until chunked upload/finalize flows are verified.

export type CommunityErrorCode =
  | "no_connection"
  | "missing_scope"
  | "page_not_found"
  | "linkedin_rejected"
  | "rate_limited"
  | "usage_limit_reached"
  | "feature_disabled"
  | "invalid_request";

export class LinkedInCommunityError extends Error {
  readonly status: number;
  readonly code: CommunityErrorCode;

  constructor(status: number, code: CommunityErrorCode, message: string) {
    super(message);
    this.name = "LinkedInCommunityError";
    this.status = status;
    this.code = code;
  }
}

export interface NormalizedComment {
  commentUrn: string;
  createdAt: string | null;
  text: string;
  authorUrn: string;
  likeCount: number | null;
  /** Display-only label; set when names are resolved (see resolveCommentAuthors). */
  authorName?: string;
  authorType?: "organization" | "person" | "unknown";
  isOwnPage?: boolean;
}

export type LinkedInReactionType =
  | "LIKE"
  | "PRAISE"
  | "APPRECIATION"
  | "EMPATHY"
  | "INTEREST"
  | "MAYBE"
  | "ENTERTAINMENT";

export interface SocialMetadataSummary {
  likeCount: number;
  commentCount: number;
  reactionCount: number;
  reactionsByType?: Partial<Record<LinkedInReactionType, number>>;
  readable?: boolean;
}

export interface NormalizedOrganizationPost {
  postUrn: string;
  createdAt: string | null;
  lifecycleState: string;
  text: string;
  textPreview: string;
  imageUrns: string[];
  reshareParentUrn?: string | null;
  isReshareDisabledByAuthor?: boolean;
  counts: SocialMetadataSummary | null;
}

const LITTLE_TEXT_RESERVED_RE = /([\\|{}@\[\]()<>#*_~])/g;

/**
 * Escapes LinkedIn Little Text Format reserved characters while preserving
 * line breaks, Unicode emojis, valid `@[Name](urn:li:organization:ID)` mentions
 * (escaping reserved chars inside `Name`), and standalone `#hashtags`
 * (sent as plain `#Tag` per Posts API examples while non-hashtag `#` like `C#` is escaped).
 */
export function escapeLittleTextCommentary(text: string): string {
  const tokenRe =
    /@\[([^\]]+)\]\((urn:li:(?:organization|person):[A-Za-z0-9_-]+)\)|(^|[\s])#([A-Za-z0-9_]+)/g;
  let result = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result += text
        .slice(lastIndex, match.index)
        .replace(LITTLE_TEXT_RESERVED_RE, "\\$1");
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const escapedName = match[1].replace(LITTLE_TEXT_RESERVED_RE, "\\$1");
      result += `@[${escapedName}](${match[2]})`;
    } else {
      const leading = match[3] ?? "";
      const tag = match[4] ?? "";
      result += `${leading}#${tag}`;
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    result += text.slice(lastIndex).replace(LITTLE_TEXT_RESERVED_RE, "\\$1");
  }
  return result;
}

/**
 * Unescapes LinkedIn Little Text Format back into displayable text.
 * Converts any `{hashtag|\#|tag}` / `{hashtag|#|tag}` templates back to `#tag`
 * and unescapes backslash-escaped reserved characters in a single pass.
 */
export function unescapeLittleTextCommentary(text: string): string {
  return text.replace(
    /\{hashtag\|\\?[#＃]\|([A-Za-z0-9_]+)\}|\\([\\|{}@\[\]()<>#*_~])/g,
    (_m, tag: string | undefined, escapedChar: string | undefined) => {
      if (tag !== undefined) return `#${tag}`;
      return escapedChar ?? "";
    }
  );
}

export interface OrganizationAnalyticsReport {
  totals: {
    followersGained: number;
    impressions: number;
    clicks: number;
    likes: number;
    comments: number;
    shares: number;
  };
  daily: Array<{
    date: string;
    followersGained: number;
    impressions: number;
    clicks: number;
    likes: number;
    comments: number;
    shares: number;
  }>;
}

/**
 * Typed interface for a future unified inbox & AI sentiment pipeline.
 * TODO: Plug into unified inbox & AI sentiment pipeline when implemented in AdStudioX.
 */
export interface CommentSentimentInput {
  platform: "linkedin";
  organizationUrn: string;
  postUrn: string;
  commentUrn: string;
  text: string;
  createdAt: string | null;
}

export function toCommentSentimentInput(
  organizationUrn: string,
  postUrn: string,
  comment: NormalizedComment
): CommentSentimentInput {
  return {
    platform: "linkedin",
    organizationUrn,
    postUrn,
    commentUrn: comment.commentUrn,
    text: comment.text,
    createdAt: comment.createdAt,
  };
}

export type UsageTrackerLike = {
  canMakeNonEssentialCall: (
    workspaceId?: string
  ) => boolean | Promise<boolean>;
  recordCall: (workspaceId?: string) => unknown | Promise<unknown>;
};

async function assertNonEssentialAllowed(
  tracker: UsageTrackerLike,
  workspaceId?: string
) {
  if (!(await tracker.canMakeNonEssentialCall(workspaceId))) {
    throw new LinkedInCommunityError(
      429,
      "usage_limit_reached",
      "Daily LinkedIn Community API usage guard (95% of development tier limit) reached. Non-essential read/analytics calls are paused until tomorrow UTC."
    );
  }
}

function bindTracker(
  tracker: UsageTrackerLike = mongoCommunityUsageTracker,
  workspaceId?: string
): UsageTrackerLike {
  if (!workspaceId) return tracker;
  return {
    canMakeNonEssentialCall: () => tracker.canMakeNonEssentialCall(workspaceId),
    recordCall: () => tracker.recordCall(workspaceId),
  };
}

function buildRestHeaders(
  accessToken: string,
  apiVersion: string,
  extra?: Record<string, string>
): Record<string, string> {
  if (!apiVersion || !/^\d{6}$/.test(apiVersion)) {
    throw new LinkedInCommunityError(
      500,
      "invalid_request",
      "Missing or invalid LINKEDIN_API_VERSION (expected YYYYMM format)."
    );
  }

  return {
    Authorization: `Bearer ${accessToken}`,
    "Linkedin-Version": apiVersion,
    "X-Restli-Protocol-Version": "2.0.0",
    ...extra,
  };
}

async function safeCommunityFetch(
  url: string,
  init: RequestInit,
  opLabel: string,
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<Response> {
  await tracker.recordCall();
  try {
    return await fetch(url, init);
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : "Network error";
    console.error(`[linkedin-community] ${opLabel}_network_error: ${safeMsg}`);
    throw new LinkedInCommunityError(
      502,
      "linkedin_rejected",
      `LinkedIn request failed (${opLabel}): ${safeMsg}`
    );
  }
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

export function toOrganizationUrn(organizationId: string | number): string {
  const raw = String(organizationId).trim();
  if (!raw) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "organizationId is required."
    );
  }
  if (raw.startsWith("urn:li:organization:")) {
    return raw;
  }
  if (/^\d+$/.test(raw)) {
    return `urn:li:organization:${raw}`;
  }
  throw new LinkedInCommunityError(
    400,
    "invalid_request",
    "organizationId must be a numeric ID or an organization URN."
  );
}

/**
 * Discovers LinkedIn Company Pages administered by the authenticated member.
 */
export async function getAdministeredOrganizations(
  accessToken: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<SaveOrganizationPageInput[]> {
  const res = await safeCommunityFetch(
    LINKEDIN_ORG_ACLS_URL,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "org_acls",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] org_acls_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected organizationAcls request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    elements?: Array<{
      organization?: string;
      role?: string;
      state?: string;
    }>;
  };
  const elements = Array.isArray(data.elements) ? data.elements : [];

  const byOrgId = new Map<string, { urn: string; role: string }>();
  for (const el of elements) {
    const urn = el.organization?.trim() || "";
    if (!urn.startsWith("urn:li:organization:")) continue;
    const orgId = urn.slice("urn:li:organization:".length);
    if (!orgId) continue;
    if (!byOrgId.has(orgId)) {
      byOrgId.set(orgId, { urn, role: el.role || "ADMINISTRATOR" });
    }
  }

  const pages: SaveOrganizationPageInput[] = [];
  for (const [orgId, meta] of byOrgId.entries()) {
    let name = `Company Page ${orgId}`;
    let vanityName: string | null = null;
    let logoUrl: string | null = null;

    try {
      const orgRes = await safeCommunityFetch(
        `${LINKEDIN_ORGANIZATIONS_URL}/${encodeURIComponent(orgId)}`,
        {
          method: "GET",
          headers: buildRestHeaders(accessToken, apiVersion),
        },
        "org_lookup",
        tracker
      );
      if (orgRes.ok) {
        const orgData = (await orgRes.json().catch(() => ({}))) as {
          localizedName?: string;
          vanityName?: string;
          logoV2?: {
            original?: string;
            cropped?: string;
          };
        };
        if (orgData.localizedName?.trim()) {
          name = orgData.localizedName.trim();
        } else if (orgData.vanityName?.trim()) {
          name = orgData.vanityName.trim();
        }
        if (orgData.vanityName?.trim()) {
          vanityName = orgData.vanityName.trim();
        }
        const rawLogo = orgData.logoV2?.cropped || orgData.logoV2?.original;
        if (typeof rawLogo === "string" && rawLogo.startsWith("http")) {
          logoUrl = rawLogo;
        }
      }
    } catch {
      // Fallback to generic Company Page <id> if organization lookup fails
    }

    pages.push({
      organizationId: orgId,
      urn: meta.urn,
      name,
      vanityName,
      logoUrl,
      role: meta.role,
    });
  }

  return pages;
}

/**
 * Step 1 + Step 2 of LinkedIn Images API upload flow.
 */
export async function uploadOrganizationImage(
  accessToken: string,
  organizationUrn: string,
  image: { mimeType: string; bytes: Uint8Array },
  apiVersion: string,
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<string> {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      image.mimeType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Unsupported image format. Allowed: JPG, PNG, GIF."
    );
  }
  if (
    image.bytes.byteLength === 0 ||
    image.bytes.byteLength > LINKEDIN_IMAGE_MAX_BYTES
  ) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      `Image size must be between 1 byte and ${LINKEDIN_IMAGE_MAX_BYTES} bytes.`
    );
  }

  const initRes = await safeCommunityFetch(
    LINKEDIN_IMAGES_INIT_URL,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({
        initializeUploadRequest: {
          owner: organizationUrn,
        },
      }),
    },
    "images_init",
    tracker
  );

  if (!initRes.ok) {
    const safeMsg = await extractSafeLinkedInError(initRes);
    console.error(
      `[linkedin-community] images_init_failed: status=${initRes.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      initRes.status === 429 ? 429 : 502,
      initRes.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected image upload initialization (HTTP ${initRes.status}): ${safeMsg}`
    );
  }

  const initData = (await initRes.json().catch(() => ({}))) as {
    value?: { uploadUrl?: string; image?: string };
  };
  const uploadUrl = initData.value?.uploadUrl?.trim();
  const imageUrn = initData.value?.image?.trim();

  if (!uploadUrl || !imageUrn) {
    throw new LinkedInCommunityError(
      502,
      "linkedin_rejected",
      "LinkedIn image initialization response missing uploadUrl or image URN."
    );
  }

  const binaryBody = new Blob([new Uint8Array(image.bytes)], {
    type: image.mimeType,
  });
  const putRes = await safeCommunityFetch(
    uploadUrl,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": image.mimeType,
      },
      body: binaryBody,
    },
    "images_upload",
    tracker
  );

  if (!putRes.ok) {
    const safeMsg = await extractSafeLinkedInError(putRes);
    console.error(
      `[linkedin-community] images_upload_failed: status=${putRes.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      putRes.status === 429 ? 429 : 502,
      putRes.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected image binary upload (HTTP ${putRes.status}): ${safeMsg}`
    );
  }

  return imageUrn;
}

export interface ArticleShareInput {
  source: string;
  title?: string;
  description?: string;
}

export type PollDuration =
  | "ONE_DAY"
  | "THREE_DAYS"
  | "SEVEN_DAYS"
  | "FOURTEEN_DAYS";

export interface PollShareInput {
  question: string;
  options: string[];
  duration: PollDuration;
}

export interface CreatePostInput {
  commentary: string;
  asDraft?: boolean;
  image?: { mimeType: string; bytes: Uint8Array } | null;
  images?: Array<{ mimeType: string; bytes: Uint8Array }>;
  article?: ArticleShareInput | null;
  poll?: PollShareInput | null;
  reshareParentUrn?: string | null;
  isReshareDisabledByAuthor?: boolean;
}

/**
 * Creates a LinkedIn organization post (text, single image, multiImage, article, poll, or reshare).
 */
export async function createOrganizationPost(
  accessToken: string,
  organizationUrn: string,
  input: CreatePostInput,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ postUrn: string; status: "DRAFT" | "PUBLISHED" }> {
  const reshareParentUrn = input.reshareParentUrn?.trim() || "";
  const commentary = input.commentary.trim();
  if (!commentary && !reshareParentUrn) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Post text is required."
    );
  }
  if (commentary.length > LINKEDIN_POST_MAX_CHARS) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      `Post text exceeds ${LINKEDIN_POST_MAX_CHARS} characters.`
    );
  }

  const imageInputs =
    input.images && input.images.length > 0
      ? input.images
      : input.image
      ? [input.image]
      : [];

  if (imageInputs.length > LINKEDIN_MULTI_IMAGE_MAX) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      `At most ${LINKEDIN_MULTI_IMAGE_MAX} images are allowed per post.`
    );
  }

  const uploadedImageUrns: string[] = [];
  for (const img of imageInputs) {
    const urn = await uploadOrganizationImage(
      accessToken,
      organizationUrn,
      img,
      apiVersion,
      tracker
    );
    uploadedImageUrns.push(urn);
  }

  const lifecycleState = input.asDraft === false ? "PUBLISHED" : "DRAFT";
  const body: Record<string, unknown> = {
    author: organizationUrn,
    commentary: commentary ? escapeLittleTextCommentary(commentary) : "",
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState,
    isReshareDisabledByAuthor: Boolean(input.isReshareDisabledByAuthor),
  };

  if (reshareParentUrn) {
    body.reshareContext = {
      parent: reshareParentUrn,
    };
  }

  if (uploadedImageUrns.length === 1) {
    body.content = {
      media: {
        id: uploadedImageUrns[0],
      },
    };
  } else if (uploadedImageUrns.length >= LINKEDIN_MULTI_IMAGE_MIN) {
    body.content = {
      multiImage: {
        images: uploadedImageUrns.map((id) => ({ id })),
      },
    };
  } else if (input.article?.source?.trim()) {
    // LinkedIn requires both source and title for article posts and does not scrape the URL.
    if (!input.article.title?.trim()) {
      throw new LinkedInCommunityError(
        400,
        "invalid_request",
        "Article title is required for link posts."
      );
    }
    body.content = {
      article: {
        source: input.article.source.trim(),
        title: input.article.title.trim(),
        ...(input.article.description?.trim()
          ? { description: input.article.description.trim() }
          : {}),
      },
    };
  } else if (input.poll) {
    const question = input.poll.question.trim();
    const options = input.poll.options.map((o) => o.trim()).filter(Boolean);
    if (!question || question.length > LINKEDIN_POLL_QUESTION_MAX) {
      throw new LinkedInCommunityError(
        400,
        "invalid_request",
        `Poll question must be 1-${LINKEDIN_POLL_QUESTION_MAX} characters.`
      );
    }
    if (options.length < 2 || options.length > 4) {
      throw new LinkedInCommunityError(
        400,
        "invalid_request",
        "Poll requires 2 to 4 options."
      );
    }
    if (options.some((o) => o.length > LINKEDIN_POLL_OPTION_MAX)) {
      throw new LinkedInCommunityError(
        400,
        "invalid_request",
        `Each poll option must be at most ${LINKEDIN_POLL_OPTION_MAX} characters.`
      );
    }
    body.content = {
      poll: {
        question,
        options: options.map((text) => ({ text })),
        settings: {
          duration: input.poll.duration || "SEVEN_DAYS",
        },
      },
    };
  }

  const res = await safeCommunityFetch(
    LINKEDIN_POSTS_URL,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify(body),
    },
    "posts_create",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] posts_create_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected post creation (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const headerUrn = res.headers.get("x-restli-id")?.trim();
  if (headerUrn) {
    return { postUrn: headerUrn, status: lifecycleState };
  }

  const data = (await res.json().catch(() => ({}))) as { id?: string };
  if (data.id?.trim()) {
    return { postUrn: data.id.trim(), status: lifecycleState };
  }

  throw new LinkedInCommunityError(
    502,
    "linkedin_rejected",
    "LinkedIn created the post but did not return a post URN."
  );
}

/**
 * Partially updates an existing post (edit commentary and/or publish a draft).
 */
export async function updateOrganizationPost(
  accessToken: string,
  postUrn: string,
  patch: { commentary?: string; lifecycleState?: "PUBLISHED" },
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const setFields: Record<string, unknown> = {};
  if (patch.commentary !== undefined) {
    const trimmed = patch.commentary.trim();
    if (!trimmed || trimmed.length > LINKEDIN_POST_MAX_CHARS) {
      throw new LinkedInCommunityError(
        400,
        "invalid_request",
        `Post text must be 1-${LINKEDIN_POST_MAX_CHARS} characters.`
      );
    }
    setFields.commentary = escapeLittleTextCommentary(trimmed);
  }
  if (patch.lifecycleState === "PUBLISHED") {
    setFields.lifecycleState = "PUBLISHED";
  }

  if (Object.keys(setFields).length === 0) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Nothing to update on post."
    );
  }

  const res = await safeCommunityFetch(
    `${LINKEDIN_POSTS_URL}/${encodeURIComponent(postUrn)}`,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
        "X-RestLi-Method": "PARTIAL_UPDATE",
      }),
      body: JSON.stringify({ patch: { $set: setFields } }),
    },
    "posts_partial_update",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] posts_update_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected post update (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Deletes an organization post via DELETE /rest/posts/{postUrn}.
 */
export async function deleteOrganizationPost(
  accessToken: string,
  postUrn: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const res = await safeCommunityFetch(
    `${LINKEDIN_POSTS_URL}/${encodeURIComponent(postUrn)}`,
    {
      method: "DELETE",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "posts_delete",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] posts_delete_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected post deletion (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Fetches social metadata counts for a single post (never uses BATCH_GET).
 */
export async function getPostSocialMetadata(
  accessToken: string,
  postUrn: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<SocialMetadataSummary> {
  const res = await safeCommunityFetch(
    `${LINKEDIN_SOCIAL_METADATA_URL}/${encodeURIComponent(postUrn)}`,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "social_metadata",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected socialMetadata request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const raw = (await res.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const payload = (
    raw.value && typeof raw.value === "object" ? raw.value : raw
  ) as {
    reactionSummaries?:
      | Record<string, { reactionType?: string; count?: number }>
      | Array<{ reactionType?: string; count?: number }>;
    commentSummary?: { count?: number; topLevelCount?: number };
  };

  let likeCount = 0;
  let reactionCount = 0;
  const reactionsByType: Partial<Record<LinkedInReactionType, number>> = {};
  const knownTypes = new Set<string>([
    "LIKE",
    "PRAISE",
    "APPRECIATION",
    "EMPATHY",
    "INTEREST",
    "MAYBE",
    "ENTERTAINMENT",
  ]);

  const recordReaction = (rawType: string, rawCount: unknown) => {
    const c = typeof rawCount === "number" && Number.isFinite(rawCount) ? rawCount : 0;
    if (c <= 0) return;
    const upper = rawType.trim().toUpperCase();
    reactionCount += c;
    if (upper === "LIKE") likeCount += c;
    if (knownTypes.has(upper)) {
      const k = upper as LinkedInReactionType;
      reactionsByType[k] = (reactionsByType[k] ?? 0) + c;
    }
  };

  if (Array.isArray(payload.reactionSummaries)) {
    for (const item of payload.reactionSummaries) {
      if (item && typeof item.reactionType === "string") {
        recordReaction(item.reactionType, item.count);
      }
    }
  } else if (
    payload.reactionSummaries &&
    typeof payload.reactionSummaries === "object"
  ) {
    for (const [key, summary] of Object.entries(payload.reactionSummaries)) {
      const typeName =
        typeof summary?.reactionType === "string" ? summary.reactionType : key;
      recordReaction(typeName, summary?.count);
    }
  }

  const commentCount =
    typeof payload.commentSummary?.count === "number"
      ? payload.commentSummary.count
      : typeof payload.commentSummary?.topLevelCount === "number"
      ? payload.commentSummary.topLevelCount
      : 0;

  return {
    likeCount,
    commentCount,
    reactionCount,
    reactionsByType,
    readable: true,
  };
}

/**
 * Lists recent posts authored by an organization with paging (non-essential read).
 */
export async function listOrganizationPosts(
  accessToken: string,
  organizationUrn: string,
  paging: { start?: number; count?: number; includeCounts?: boolean } = {},
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{
  posts: NormalizedOrganizationPost[];
  paging: { start: number; count: number; total: number | null };
}> {
  await assertNonEssentialAllowed(tracker);

  const start = Math.max(0, paging.start ?? 0);
  const count = Math.min(Math.max(1, paging.count ?? 10), 25);
  const url = `${LINKEDIN_POSTS_URL}?q=author&author=${encodeURIComponent(
    organizationUrn
  )}&viewContext=AUTHOR&start=${start}&count=${count}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "posts_list",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] posts_list_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected posts list request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    paging?: { start?: number; count?: number; total?: number };
    elements?: Array<{
      id?: string;
      createdAt?: number;
      lifecycleState?: string;
      commentary?: string;
      isReshareDisabledByAuthor?: boolean;
      reshareContext?: { parent?: string };
      content?: {
        media?: { id?: string };
        multiImage?: { images?: Array<{ id?: string }> };
      };
    }>;
  };
  const elements = Array.isArray(data.elements) ? data.elements : [];

  const posts: NormalizedOrganizationPost[] = [];
  for (const el of elements) {
    const postUrn = el.id || "";
    const imageUrns: string[] = [];
    if (el.content?.media?.id?.startsWith("urn:li:image:")) {
      imageUrns.push(el.content.media.id);
    } else if (Array.isArray(el.content?.multiImage?.images)) {
      for (const img of el.content.multiImage.images) {
        if (img?.id?.startsWith("urn:li:image:")) {
          imageUrns.push(img.id);
        }
      }
    }

    let counts: SocialMetadataSummary | null = null;
    if (
      paging.includeCounts === true &&
      postUrn &&
      await tracker.canMakeNonEssentialCall()
    ) {
      try {
        counts = await getPostSocialMetadata(
          accessToken,
          postUrn,
          apiVersion,
          tracker
        );
      } catch {
        counts = null;
      }
    }

    const fullText = unescapeLittleTextCommentary(el.commentary || "");
    posts.push({
      postUrn,
      createdAt:
        typeof el.createdAt === "number"
          ? new Date(el.createdAt).toISOString()
          : null,
      lifecycleState: el.lifecycleState || "PUBLISHED",
      text: fullText,
      textPreview: fullText.slice(0, 140),
      imageUrns,
      reshareParentUrn: el.reshareContext?.parent ?? null,
      isReshareDisabledByAuthor: Boolean(el.isReshareDisabledByAuthor),
      counts,
    });
  }

  return {
    posts,
    paging: {
      start: data.paging?.start ?? start,
      count: data.paging?.count ?? count,
      total: typeof data.paging?.total === "number" ? data.paging.total : null,
    },
  };
}

/**
 * Fetches comments on a post from /rest/socialActions/{postUrn}/comments with paging.
 */
export async function getPostComments(
  accessToken: string,
  postUrn: string,
  paging: { start?: number; count?: number } = {},
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{
  comments: NormalizedComment[];
  paging: { start: number; count: number; total: number | null };
}> {
  const trimmedUrn = postUrn.trim();
  if (!trimmedUrn) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "postUrn is required."
    );
  }

  const start = Math.max(0, paging.start ?? 0);
  const count = Math.min(Math.max(1, paging.count ?? 20), 100);
  const url = `${LINKEDIN_SOCIAL_ACTIONS_URL}/${encodeURIComponent(
    trimmedUrn
  )}/comments?start=${start}&count=${count}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "comments_get",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] comments_get_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected comments request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    paging?: { start?: number; count?: number; total?: number };
    elements?: Array<{
      commentUrn?: string;
      $URN?: string;
      id?: string;
      actor?: string;
      created?: { time?: number };
      message?: { text?: string };
      likesSummary?: {
        totalLikes?: number;
        aggregatedTotalLikes?: number;
      };
      reactionSummaries?: Record<string, { count?: number }>;
    }>;
  };
  const elements = Array.isArray(data.elements) ? data.elements : [];

  const comments: NormalizedComment[] = elements.map((el) => {
    let likeCount: number | null = null;
    if (typeof el.likesSummary?.totalLikes === "number") {
      likeCount = el.likesSummary.totalLikes;
    } else if (typeof el.likesSummary?.aggregatedTotalLikes === "number") {
      likeCount = el.likesSummary.aggregatedTotalLikes;
    } else if (
      el.reactionSummaries &&
      typeof el.reactionSummaries === "object"
    ) {
      let sum = 0;
      let hasAny = false;
      for (const s of Object.values(el.reactionSummaries)) {
        if (typeof s?.count === "number") {
          sum += s.count;
          hasAny = true;
        }
      }
      if (hasAny) likeCount = sum;
    }

    return {
      commentUrn: el.commentUrn || el.$URN || el.id || "",
      createdAt:
        typeof el.created?.time === "number"
          ? new Date(el.created.time).toISOString()
          : null,
      text: el.message?.text || "",
      authorUrn: el.actor || "unknown",
      likeCount,
    };
  });

  return {
    comments,
    paging: {
      start: data.paging?.start ?? start,
      count: data.paging?.count ?? count,
      total: typeof data.paging?.total === "number" ? data.paging.total : null,
    },
  };
}

/**
 * Creates a top-level comment or reply on a post as the organization.
 */
export async function createPostComment(
  accessToken: string,
  organizationUrn: string,
  postUrn: string,
  text: string,
  parentCommentUrn?: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ commentUrn: string }> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Comment text is required."
    );
  }

  const body: Record<string, unknown> = {
    actor: organizationUrn,
    object: postUrn,
    message: { text: trimmed },
  };
  if (parentCommentUrn?.trim()) {
    body.parentComment = parentCommentUrn.trim();
  }

  const url = `${LINKEDIN_SOCIAL_ACTIONS_URL}/${encodeURIComponent(
    postUrn
  )}/comments`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify(body),
    },
    "comments_create",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] comments_create_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected comment creation (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const headerUrn = res.headers.get("x-restli-id")?.trim();
  if (headerUrn) return { commentUrn: headerUrn };

  const data = (await res.json().catch(() => ({}))) as {
    commentUrn?: string;
    id?: string;
  };
  return { commentUrn: data.commentUrn || data.id || "created" };
}

/**
 * Deletes a comment on a post as the organization.
 */
export async function deletePostComment(
  accessToken: string,
  organizationUrn: string,
  postUrn: string,
  commentId: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const url = `${LINKEDIN_SOCIAL_ACTIONS_URL}/${encodeURIComponent(
    postUrn
  )}/comments/${encodeURIComponent(commentId)}?actor=${encodeURIComponent(
    organizationUrn
  )}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "DELETE",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "comments_delete",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] comments_delete_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected comment deletion (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Edits an existing comment's message text via
 * POST /rest/socialActions/{postUrn}/comments/{commentId}?actor={organizationUrn}
 * with X-RestLi-Method: PARTIAL_UPDATE. LinkedIn requires `actor` when the
 * comment was made as an organization (Comments API docs).
 */
export async function updatePostComment(
  accessToken: string,
  organizationUrn: string,
  postUrn: string,
  commentId: string,
  text: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Comment text is required."
    );
  }

  const url = `${LINKEDIN_SOCIAL_ACTIONS_URL}/${encodeURIComponent(
    postUrn
  )}/comments/${encodeURIComponent(commentId)}?actor=${encodeURIComponent(
    organizationUrn
  )}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
        "X-RestLi-Method": "PARTIAL_UPDATE",
      }),
      body: JSON.stringify({
        patch: {
          message: {
            $set: {
              text: trimmed,
            },
          },
        },
      }),
    },
    "comments_update",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected comment edit (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Deletes a reaction on a post or comment as the organization.
 * DELETE /rest/reactions/(actor:{encodedOrgUrn},entity:{encodedTargetUrn})
 */
export async function deleteReactionOnTarget(
  accessToken: string,
  organizationUrn: string,
  targetUrn: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const url = `${LINKEDIN_REACTIONS_URL}/(actor:${encodeURIComponent(
    organizationUrn
  )},entity:${encodeURIComponent(targetUrn)})`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "DELETE",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "reactions_delete",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected reaction removal (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Opens or closes comments on a post via /rest/socialMetadata/{postUrn} PARTIAL_UPDATE.
 */
export async function setPostCommentsState(
  accessToken: string,
  postUrn: string,
  commentsState: "OPEN" | "CLOSED",
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const res = await safeCommunityFetch(
    `${LINKEDIN_SOCIAL_METADATA_URL}/${encodeURIComponent(postUrn)}`,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
        "X-RestLi-Method": "PARTIAL_UPDATE",
      }),
      body: JSON.stringify({
        patch: {
          $set: {
            commentsState,
          },
        },
      }),
    },
    "social_metadata_comments_state",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected comment settings update (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

export interface PostShareAnalytics {
  impressionCount: number;
  uniqueImpressionsCount: number;
  clickCount: number;
  engagement: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
}

/**
 * Fetches lifetime organic analytics for a single post via organizationalEntityShareStatistics.
 */
export async function getPostShareAnalytics(
  accessToken: string,
  organizationUrn: string,
  postUrn: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<PostShareAnalytics> {
  await assertNonEssentialAllowed(tracker);

  const paramName = postUrn.includes(":ugcPost:") ? "ugcPosts[0]" : "shares[0]";
  const url = `${LINKEDIN_SHARE_STATS_URL}?q=organizationalEntity&organizationalEntity=${encodeURIComponent(
    organizationUrn
  )}&${paramName}=${encodeURIComponent(postUrn)}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Linkedin-Version": apiVersion,
      },
    },
    "post_share_analytics",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected post analytics request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    elements?: Array<{
      totalShareStatistics?: {
        impressionCount?: number;
        uniqueImpressionsCount?: number;
        clickCount?: number;
        engagement?: number;
        likeCount?: number;
        commentCount?: number;
        shareCount?: number;
      };
    }>;
  };

  const stats = data.elements?.[0]?.totalShareStatistics ?? {};
  return {
    impressionCount: stats.impressionCount ?? 0,
    uniqueImpressionsCount: stats.uniqueImpressionsCount ?? 0,
    clickCount: stats.clickCount ?? 0,
    engagement: stats.engagement ?? 0,
    likeCount: stats.likeCount ?? 0,
    commentCount: stats.commentCount ?? 0,
    shareCount: stats.shareCount ?? 0,
  };
}
export async function createReactionOnTarget(
  accessToken: string,
  organizationUrn: string,
  targetUrn: string,
  reactionType: string = "LIKE",
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ ok: true }> {
  const url = `${LINKEDIN_REACTIONS_URL}?actor=${encodeURIComponent(
    organizationUrn
  )}`;

  const res = await safeCommunityFetch(
    url,
    {
      method: "POST",
      headers: buildRestHeaders(accessToken, apiVersion, {
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({
        root: targetUrn,
        reactionType,
      }),
    },
    "reactions_create",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-community] reactions_create_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected reaction request (HTTP ${res.status}): ${safeMsg}`
    );
  }

  return { ok: true };
}

/**
 * Fetches read-only organization follower and share statistics for a date range.
 */
export async function getOrganizationAnalytics(
  accessToken: string,
  organizationUrn: string,
  days: 7 | 30 | 90,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  now: Date = new Date(),
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<OrganizationAnalyticsReport> {
  await assertNonEssentialAllowed(tracker);

  const endMs = now.getTime();
  const startMs = endMs - (days - 1) * 24 * 60 * 60 * 1000;
  const timeIntervals = `(timeRange:(start:${startMs},end:${endMs}),timeGranularityType:DAY)`;

  const followerUrl = `${LINKEDIN_FOLLOWER_STATS_URL}?q=organizationalEntity&organizationalEntity=${encodeURIComponent(
    organizationUrn
  )}&timeIntervals=${timeIntervals}`;
  const shareUrl = `${LINKEDIN_SHARE_STATS_URL}?q=organizationalEntity&organizationalEntity=${encodeURIComponent(
    organizationUrn
  )}&timeIntervals=${timeIntervals}`;

  const [followerRes, shareRes] = await Promise.all([
    safeCommunityFetch(
      followerUrl,
      { method: "GET", headers: buildRestHeaders(accessToken, apiVersion) },
      "follower_stats",
      tracker
    ),
    safeCommunityFetch(
      shareUrl,
      { method: "GET", headers: buildRestHeaders(accessToken, apiVersion) },
      "share_stats",
      tracker
    ),
  ]);

  if (!followerRes.ok) {
    const safeMsg = await extractSafeLinkedInError(followerRes);
    throw new LinkedInCommunityError(
      followerRes.status === 429 ? 429 : 502,
      followerRes.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected follower statistics (HTTP ${followerRes.status}): ${safeMsg}`
    );
  }
  if (!shareRes.ok) {
    const safeMsg = await extractSafeLinkedInError(shareRes);
    throw new LinkedInCommunityError(
      shareRes.status === 429 ? 429 : 502,
      shareRes.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected share statistics (HTTP ${shareRes.status}): ${safeMsg}`
    );
  }

  const followerData = (await followerRes.json().catch(() => ({}))) as {
    elements?: Array<{
      timeRange?: { start?: number };
      followerGains?: { organicFollowerGain?: number; paidFollowerGain?: number };
    }>;
  };
  const shareData = (await shareRes.json().catch(() => ({}))) as {
    elements?: Array<{
      timeRange?: { start?: number };
      totalShareStatistics?: {
        impressionCount?: number;
        clickCount?: number;
        likeCount?: number;
        commentCount?: number;
        shareCount?: number;
      };
    }>;
  };

  const byDate = new Map<
    string,
    {
      date: string;
      followersGained: number;
      impressions: number;
      clicks: number;
      likes: number;
      comments: number;
      shares: number;
    }
  >();

  const ensureDate = (ts?: number) => {
    const d =
      typeof ts === "number"
        ? new Date(ts).toISOString().slice(0, 10)
        : "Unknown";
    if (!byDate.has(d)) {
      byDate.set(d, {
        date: d,
        followersGained: 0,
        impressions: 0,
        clicks: 0,
        likes: 0,
        comments: 0,
        shares: 0,
      });
    }
    return byDate.get(d)!;
  };

  for (const el of followerData.elements ?? []) {
    const row = ensureDate(el.timeRange?.start);
    const organic = el.followerGains?.organicFollowerGain ?? 0;
    const paid = el.followerGains?.paidFollowerGain ?? 0;
    row.followersGained += organic + paid;
  }

  for (const el of shareData.elements ?? []) {
    const row = ensureDate(el.timeRange?.start);
    const stats = el.totalShareStatistics;
    row.impressions += stats?.impressionCount ?? 0;
    row.clicks += stats?.clickCount ?? 0;
    row.likes += stats?.likeCount ?? 0;
    row.comments += stats?.commentCount ?? 0;
    row.shares += stats?.shareCount ?? 0;
  }

  const daily = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const totals = daily.reduce(
    (acc, r) => ({
      followersGained: acc.followersGained + r.followersGained,
      impressions: acc.impressions + r.impressions,
      clicks: acc.clicks + r.clicks,
      likes: acc.likes + r.likes,
      comments: acc.comments + r.comments,
      shares: acc.shares + r.shares,
    }),
    {
      followersGained: 0,
      impressions: 0,
      clicks: 0,
      likes: 0,
      comments: 0,
      shares: 0,
    }
  );

  return { totals, daily };
}

async function requireCommunityPage(
  store: LinkedInStore,
  clientId: string,
  organizationId: string | number,
  requiredScope: string
) {
  const connection = await store.getConnectionByWorkspace(clientId, "community");
  if (!connection || connection.status !== "connected") {
    throw new LinkedInCommunityError(
      400,
      "no_connection",
      "No active LinkedIn Pages (Community) connection found. Please connect LinkedIn Pages first."
    );
  }

  if (!connection.grantedScopes.includes(requiredScope)) {
    throw new LinkedInCommunityError(
      403,
      "missing_scope",
      `Missing required ${requiredScope} scope. Update LINKEDIN_COMMUNITY_SCOPES in .env and reconnect LinkedIn Pages.`
    );
  }

  const targetUrn = toOrganizationUrn(organizationId);
  const ownedPages = await store.getOrganizationPagesByWorkspace(clientId);
  const ownsPage = ownedPages.some(
    (p) =>
      p.urn === targetUrn || `urn:li:organization:${p.organizationId}` === targetUrn
  );

  if (!ownsPage) {
    throw new LinkedInCommunityError(
      404,
      "page_not_found",
      "Company Page not found among your connected LinkedIn Pages. Please reconnect LinkedIn Pages."
    );
  }

  return { connection, targetUrn };
}

export async function createOrganizationPostForClient(params: {
  clientId: string;
  organizationId: string | number;
  commentary: string;
  asDraft?: boolean;
  image?: { mimeType: string; bytes: Uint8Array } | null;
  images?: Array<{ mimeType: string; bytes: Uint8Array }>;
  article?: ArticleShareInput | null;
  poll?: PollShareInput | null;
  reshareParentUrn?: string | null;
  isReshareDisabledByAuthor?: boolean;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}): Promise<{ postUrn: string; status: "DRAFT" | "PUBLISHED" }> {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return createOrganizationPost(
    accessToken,
    targetUrn,
    {
      commentary: params.commentary,
      asDraft: params.asDraft,
      image: params.image,
      images: params.images,
      article: params.article,
      poll: params.poll,
      reshareParentUrn: params.reshareParentUrn,
      isReshareDisabledByAuthor: params.isReshareDisabledByAuthor,
    },
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function getImageDownloadUrl(
  accessToken: string,
  imageUrn: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<{ downloadUrl: string | null; expiresAt: number | null }> {
  const res = await safeCommunityFetch(
    `${LINKEDIN_IMAGES_URL}/${encodeURIComponent(imageUrn)}`,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "images_get",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn rejected image lookup (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    downloadUrl?: string;
    downloadUrlExpiresAt?: number;
  };
  return {
    downloadUrl: data.downloadUrl?.trim() || null,
    expiresAt:
      typeof data.downloadUrlExpiresAt === "number"
        ? data.downloadUrlExpiresAt
        : null,
  };
}

export async function getImageDownloadUrlForClient(params: {
  clientId: string;
  organizationId: string | number;
  imageUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";
  const boundTracker = bindTracker(params.tracker, params.clientId);
  await assertNonEssentialAllowed(boundTracker);

  const { connection } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "r_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return getImageDownloadUrl(
    accessToken,
    params.imageUrn,
    apiVersion,
    boundTracker
  );
}

export async function getPostSocialMetadataForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";
  const boundTracker = bindTracker(params.tracker, params.clientId);
  await assertNonEssentialAllowed(boundTracker);

  const { connection } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "r_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return getPostSocialMetadata(
    accessToken,
    params.postUrn,
    apiVersion,
    boundTracker
  );
}

export async function updateOrganizationPostForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  commentary?: string;
  lifecycleState?: "PUBLISHED";
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return updateOrganizationPost(
    accessToken,
    params.postUrn,
    { commentary: params.commentary, lifecycleState: params.lifecycleState },
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function deleteOrganizationPostForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return deleteOrganizationPost(
    accessToken,
    params.postUrn,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function listOrganizationPostsForClient(params: {
  clientId: string;
  organizationId: string | number;
  start?: number;
  count?: number;
  includeCounts?: boolean;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "r_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return listOrganizationPosts(
    accessToken,
    targetUrn,
    {
      start: params.start,
      count: params.count,
      includeCounts: params.includeCounts ?? false,
    },
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function getPostCommentsForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  start?: number;
  count?: number;
  /** Look up display names for commenters (one extra call per page of comments). */
  resolveAuthorNames?: boolean;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "r_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  const tracker = bindTracker(params.tracker, params.clientId);
  const result = await getPostComments(
    accessToken,
    params.postUrn,
    { start: params.start, count: params.count },
    apiVersion,
    tracker
  );

  if (!params.resolveAuthorNames) return result;

  const pages = await store
    .getOrganizationPagesByWorkspace(params.clientId)
    .catch(() => []);
  return {
    ...result,
    comments: await resolveCommentAuthors(
      accessToken,
      result.comments,
      targetUrn,
      pages,
      apiVersion,
      tracker
    ),
  };
}

/**
 * Adds a display label to each comment author, for display only (never stored):
 * - the Page's own comments: its name, flagged isOwnPage;
 * - other Company Pages: name from /rest/organizationsLookup (one batched call);
 * - people: "LinkedIn member". LinkedIn does not give Community Management apps
 *   access to members' names (the Profile API is restricted to approved partners).
 */
export async function resolveCommentAuthors(
  accessToken: string,
  comments: NormalizedComment[],
  ownOrganizationUrn: string,
  knownPages: Array<{ organizationId: string; urn?: string; name: string }>,
  apiVersion: string,
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<NormalizedComment[]> {
  const ORG_PREFIX = "urn:li:organization:";
  const names = new Map<string, string>();
  for (const page of knownPages) {
    names.set(page.organizationId, page.name);
  }

  const unknownOrgIds = Array.from(
    new Set(
      comments
        .map((c) => c.authorUrn)
        .filter((urn) => urn.startsWith(ORG_PREFIX))
        .map((urn) => urn.slice(ORG_PREFIX.length))
        .filter((id) => /^\d+$/.test(id) && !names.has(id))
    )
  );

  if (unknownOrgIds.length > 0 && (await tracker.canMakeNonEssentialCall())) {
    try {
      const res = await safeCommunityFetch(
        `${LINKEDIN_ORGANIZATIONS_LOOKUP_URL}?ids=List(${unknownOrgIds.join(",")})`,
        { method: "GET", headers: buildRestHeaders(accessToken, apiVersion) },
        "org_names_lookup",
        tracker
      );
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          results?: Record<string, { localizedName?: string; vanityName?: string }>;
        };
        for (const [id, org] of Object.entries(data.results ?? {})) {
          const name = org?.localizedName?.trim() || org?.vanityName?.trim();
          if (name) names.set(id, name);
        }
      }
    } catch {
      // Names are cosmetic: fall back to a generic label.
    }
  }

  return comments.map((c) => {
    if (c.authorUrn.startsWith(ORG_PREFIX)) {
      const id = c.authorUrn.slice(ORG_PREFIX.length);
      return {
        ...c,
        authorName: names.get(id) ?? "Company Page",
        authorType: "organization" as const,
        isOwnPage: c.authorUrn === ownOrganizationUrn,
      };
    }
    if (c.authorUrn.startsWith("urn:li:person:")) {
      return {
        ...c,
        authorName: "LinkedIn member",
        authorType: "person" as const,
        isOwnPage: false,
      };
    }
    return { ...c, authorName: "LinkedIn user", authorType: "unknown" as const, isOwnPage: false };
  });
}

export async function createPostCommentForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  text: string;
  parentCommentUrn?: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return createPostComment(
    accessToken,
    targetUrn,
    params.postUrn,
    params.text,
    params.parentCommentUrn,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function deletePostCommentForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  commentId: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return deletePostComment(
    accessToken,
    targetUrn,
    params.postUrn,
    params.commentId,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function createReactionForClient(params: {
  clientId: string;
  organizationId: string | number;
  targetUrn: string;
  reactionType?: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return createReactionOnTarget(
    accessToken,
    targetUrn,
    params.targetUrn,
    params.reactionType ?? "LIKE",
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function getOrganizationAnalyticsForClient(params: {
  clientId: string;
  organizationId: string | number;
  days: number;
  store?: LinkedInStore;
  apiVersion?: string;
  now?: Date;
  tracker?: UsageTrackerLike;
}) {
  if (![7, 30, 90].includes(params.days)) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "days must be 7, 30, or 90."
    );
  }

  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "rw_organization_admin"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return getOrganizationAnalytics(
    accessToken,
    targetUrn,
    params.days as 7 | 30 | 90,
    apiVersion,
    params.now,
    bindTracker(params.tracker, params.clientId)
  );
}

/**
 * Fetches ONLY the OIDC `sub` claim from LinkedIn /v2/userinfo and returns `urn:li:person:<sub>`.
 * Never stores or logs name, email, or picture.
 */
export async function getMemberPersonUrn(
  accessToken: string,
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<string> {
  const res = await safeCommunityFetch(
    LINKEDIN_USERINFO_URL,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    "member_userinfo",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    console.error(
      `[linkedin-member] userinfo_failed: status=${res.status} message=${safeMsg}`
    );
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `LinkedIn userinfo failed (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as { sub?: unknown };
  const sub = typeof data.sub === "string" ? data.sub.trim() : "";
  if (!sub) {
    throw new LinkedInCommunityError(
      502,
      "linkedin_rejected",
      "LinkedIn userinfo did not return a member subject identifier (sub)."
    );
  }

  return `urn:li:person:${sub}`;
}

async function requireMemberConnection(
  store: LinkedInStore,
  clientId: string,
  requiredScope: string,
  authorUrn?: string
) {
  if (!isLinkedInMemberEnabled()) {
    throw new LinkedInCommunityError(
      403,
      "feature_disabled",
      "Personal profile posting is currently disabled."
    );
  }

  const connection = await store.getConnectionByWorkspace(clientId, "member");
  if (!connection || connection.status !== "connected") {
    throw new LinkedInCommunityError(
      400,
      "no_connection",
      "No active LinkedIn My profile connection found. Please connect My profile first."
    );
  }

  if (!connection.grantedScopes.includes(requiredScope)) {
    throw new LinkedInCommunityError(
      403,
      "missing_scope",
      `Missing required ${requiredScope} scope. Update LINKEDIN_MEMBER_SCOPES and reconnect My profile.`
    );
  }

  const personUrn = connection.personUrn?.trim() || "";
  if (!personUrn || !personUrn.startsWith("urn:li:person:")) {
    throw new LinkedInCommunityError(
      400,
      "no_connection",
      "No person URN stored for My profile. Please reconnect My profile."
    );
  }

  if (authorUrn && authorUrn.trim() !== personUrn) {
    throw new LinkedInCommunityError(
      403,
      "invalid_request",
      "Author URN does not match the connected LinkedIn profile."
    );
  }

  return { connection, personUrn };
}

export async function createMemberPostForClient(params: {
  clientId: string;
  authorUrn?: string;
  commentary: string;
  asDraft?: boolean;
  image?: { mimeType: string; bytes: Uint8Array } | null;
  images?: Array<{ mimeType: string; bytes: Uint8Array }>;
  article?: ArticleShareInput | null;
  poll?: PollShareInput | null;
  reshareParentUrn?: string | null;
  isReshareDisabledByAuthor?: boolean;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}): Promise<{ postUrn: string; status: "DRAFT" | "PUBLISHED" }> {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, personUrn } = await requireMemberConnection(
    store,
    params.clientId,
    "w_member_social",
    params.authorUrn
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return createOrganizationPost(
    accessToken,
    personUrn,
    {
      commentary: params.commentary,
      asDraft: params.asDraft,
      image: params.image,
      images: params.images,
      article: params.article,
      poll: params.poll,
      reshareParentUrn: params.reshareParentUrn,
      isReshareDisabledByAuthor: params.isReshareDisabledByAuthor,
    },
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function updateMemberPostForClient(params: {
  clientId: string;
  authorUrn?: string;
  postUrn: string;
  commentary?: string;
  lifecycleState?: "PUBLISHED";
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection } = await requireMemberConnection(
    store,
    params.clientId,
    "w_member_social",
    params.authorUrn
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return updateOrganizationPost(
    accessToken,
    params.postUrn,
    { commentary: params.commentary, lifecycleState: params.lifecycleState },
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function deleteMemberPostForClient(params: {
  clientId: string;
  authorUrn?: string;
  postUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection } = await requireMemberConnection(
    store,
    params.clientId,
    "w_member_social",
    params.authorUrn
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return deleteOrganizationPost(
    accessToken,
    params.postUrn,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export interface LookedUpOrganization {
  organizationId: string;
  urn: string;
  name: string;
  vanityName: string;
}

/**
 * Resolves an organization by vanityName or LinkedIn company URL using
 * GET /rest/organizations?q=vanityName&vanityName={slug}.
 */
export async function lookupOrganizationByVanityName(
  accessToken: string,
  query: string,
  apiVersion: string = process.env.LINKEDIN_API_VERSION?.trim() || "",
  tracker: UsageTrackerLike = mongoCommunityUsageTracker
): Promise<LookedUpOrganization | null> {
  const vanityName = parseLinkedInCompanyVanityName(query);
  if (!vanityName) {
    throw new LinkedInCommunityError(
      400,
      "invalid_request",
      "Enter a valid LinkedIn company page slug or URL (e.g. https://www.linkedin.com/company/acme)."
    );
  }

  const res = await safeCommunityFetch(
    `${LINKEDIN_ORGANIZATIONS_URL}?q=vanityName&vanityName=${encodeURIComponent(
      vanityName
    )}`,
    {
      method: "GET",
      headers: buildRestHeaders(accessToken, apiVersion),
    },
    "organizations_vanity_lookup",
    tracker
  );

  if (!res.ok) {
    const safeMsg = await extractSafeLinkedInError(res);
    throw new LinkedInCommunityError(
      res.status === 429 ? 429 : 502,
      res.status === 429 ? "rate_limited" : "linkedin_rejected",
      `Could not look up that LinkedIn company page (HTTP ${res.status}): ${safeMsg}`
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    elements?: Array<{
      id?: number | string;
      localizedName?: string;
      vanityName?: string;
    }>;
  };
  const first = Array.isArray(data.elements) ? data.elements[0] : undefined;
  if (!first || first.id === undefined || first.id === null) {
    return null;
  }

  const organizationId = String(first.id).trim();
  if (!organizationId) return null;

  return {
    organizationId,
    urn: `urn:li:organization:${organizationId}`,
    name: first.localizedName?.trim() || vanityName,
    vanityName: first.vanityName?.trim() || vanityName,
  };
}

export async function lookupOrganizationByVanityNameForClient(params: {
  clientId: string;
  query: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}): Promise<LookedUpOrganization | null> {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";
  const boundTracker = bindTracker(params.tracker, params.clientId);
  await assertNonEssentialAllowed(boundTracker);

  const connection = await store.getConnectionByWorkspace(
    params.clientId,
    "community"
  );
  if (!connection || connection.status !== "connected") {
    throw new LinkedInCommunityError(
      400,
      "no_connection",
      "LinkedIn Pages is not connected."
    );
  }
  if (!connection.grantedScopes.includes("r_organization_social")) {
    throw new LinkedInCommunityError(
      403,
      "missing_scope",
      "Missing permission to look up LinkedIn company pages. Please reconnect LinkedIn Pages."
    );
  }

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return lookupOrganizationByVanityName(
    accessToken,
    params.query,
    apiVersion,
    boundTracker
  );
}

export async function deleteReactionForClient(params: {
  clientId: string;
  organizationId: string | number;
  targetUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn: orgUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return deleteReactionOnTarget(
    accessToken,
    orgUrn,
    params.targetUrn,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function updatePostCommentForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  commentId: string;
  text: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social_feed"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return updatePostComment(
    accessToken,
    targetUrn,
    params.postUrn,
    params.commentId,
    params.text,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function setPostCommentsStateForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  commentsState: "OPEN" | "CLOSED";
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}) {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "w_organization_social"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return setPostCommentsState(
    accessToken,
    params.postUrn,
    params.commentsState,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}

export async function getPostShareAnalyticsForClient(params: {
  clientId: string;
  organizationId: string | number;
  postUrn: string;
  store?: LinkedInStore;
  apiVersion?: string;
  tracker?: UsageTrackerLike;
}): Promise<PostShareAnalytics> {
  const store = params.store ?? linkedInStore;
  const apiVersion =
    params.apiVersion ?? process.env.LINKEDIN_API_VERSION?.trim() ?? "";

  const { connection, targetUrn } = await requireCommunityPage(
    store,
    params.clientId,
    params.organizationId,
    "rw_organization_admin"
  );

  const accessToken = decryptSecret(connection.encryptedAccessToken);
  return getPostShareAnalytics(
    accessToken,
    targetUrn,
    params.postUrn,
    apiVersion,
    bindTracker(params.tracker, params.clientId)
  );
}
