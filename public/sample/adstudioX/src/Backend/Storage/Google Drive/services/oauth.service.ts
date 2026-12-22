import crypto from "crypto";
import { Auth, google } from "googleapis";
import {
  DEFAULT_ROOT_FOLDER_NAME,
  DRIVE_OAUTH_SCOPES,
  DRIVE_REQUEST_TIMEOUT_MS,
  DRIVE_REQUIRED_SCOPE,
  OAUTH_STATE_TTL_MS,
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
  getGoogleOAuthConfig,
} from "../config/constants";
import {
  consumeOAuthStateRecord,
  findDriveConnectorByOrg,
  recordDriveAuditEvent,
  saveEncryptedDriveConnector,
  saveOAuthStateRecord,
} from "../models/connector.model";
import { DriveConnectorError } from "../utils/errors";
import { getAuthenticatedStorageOrg } from "../../shared/auth.middleware";
import { consumeRateLimitToken } from "../../shared/rateLimit.middleware";
import type { SharedAuthOrgContext } from "../../shared/types";

const STATE_SIGNING_SECRET =
  process.env.ADSTUDIOX_SESSION_SECRET ||
  "adstudiox-pentalcloud-byos-session-secret-2026";

export async function requireAuthenticatedOrg(): Promise<SharedAuthOrgContext> {
  const org = await getAuthenticatedStorageOrg();
  if (!org) {
    throw new DriveConnectorError(
      "REAUTH_REQUIRED",
      401,
      "Authentication required. Please sign in to manage Google Drive connectors."
    );
  }
  return org;
}

export function enforceDriveRateLimit(
  orgId: string,
  routeKey: "auth" | "callback" | "test"
): void {
  const { allowed } = consumeRateLimitToken({
    key: `gdrive:${orgId}:${routeKey}`,
    maxRequests: RATE_LIMIT_MAX_REQUESTS,
    windowMs: RATE_LIMIT_WINDOW_MS,
  });

  if (!allowed) {
    throw new DriveConnectorError(
      "RATE_LIMITED",
      429,
      "Too many Google Drive OAuth or verification requests. Wait a minute before retrying."
    );
  }
}

export function createOAuth2Client(requestOrigin?: string): Auth.OAuth2Client {
  const { clientId, clientSecret, redirectUri } =
    getGoogleOAuthConfig(requestOrigin);
  if (!clientId || !clientSecret) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      500,
      "Google OAuth client credentials are not configured in server environment."
    );
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

function signOAuthStatePayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", STATE_SIGNING_SECRET)
    .update(payloadB64)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(48).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

/**
 * Generates an OAuth 2.0 authorization URL with PKCE (S256) and signed state bound to orgId.
 */
export async function buildGoogleAuthUrl(
  orgId: string,
  requestOrigin?: string
): Promise<string> {
  const oauth2Client = createOAuth2Client(requestOrigin);
  const nonce = crypto.randomBytes(16).toString("hex");
  const exp = Date.now() + OAUTH_STATE_TTL_MS;
  const payloadB64 = Buffer.from(
    JSON.stringify({ orgId, nonce, exp }),
    "utf8"
  ).toString("base64url");
  const sig = signOAuthStatePayload(payloadB64);
  const state = `${payloadB64}.${sig}`;

  const { codeVerifier, codeChallenge } = createPkcePair();

  await saveOAuthStateRecord({
    state,
    nonce,
    orgId,
    codeVerifier,
    expiresAt: new Date(exp).toISOString(),
    createdAt: new Date().toISOString(),
  });

  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: DRIVE_OAUTH_SCOPES,
    state,
    code_challenge_method: Auth.CodeChallengeMethod.S256,
    code_challenge: codeChallenge,
  });
}

function verifyAndParseStateToken(
  stateToken: string,
  expectedOrgId: string
): { nonce: string; orgId: string } {
  const parts = stateToken.split(".");
  if (parts.length !== 2) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "Invalid OAuth state parameter."
    );
  }

  const [payloadB64, providedSig] = parts;
  const expectedSig = signOAuthStatePayload(payloadB64);
  if (!safeEqual(providedSig, expectedSig)) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "OAuth state signature mismatch."
    );
  }

  let parsed: { orgId?: string; nonce?: string; exp?: number };
  try {
    parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { orgId?: string; nonce?: string; exp?: number };
  } catch {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "Malformed OAuth state payload."
    );
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "OAuth session expired. Please click Connect with Google again."
    );
  }

  if (!parsed.nonce || parsed.orgId !== expectedOrgId) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      403,
      "OAuth state does not match your signed-in workspace."
    );
  }

  return { nonce: parsed.nonce, orgId: parsed.orgId };
}

/**
 * Handles Google OAuth callback: verifies CSRF state, exchanges code with PKCE verifier,
 * checks refresh_token + drive.file scope, auto-creates default root folder, and saves encrypted token.
 */
export async function handleGoogleOAuthCallback(params: {
  orgId: string;
  code: string | null;
  state: string | null;
  errorParam: string | null;
  requestOrigin?: string;
}): Promise<void> {
  if (params.errorParam) {
    throw new DriveConnectorError(
      "OAUTH_DENIED",
      400,
      "Google Drive authorization was declined or cancelled."
    );
  }

  if (!params.code || !params.state) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "Missing authorization code or state parameter."
    );
  }

  const verified = verifyAndParseStateToken(params.state, params.orgId);
  const storedState = await consumeOAuthStateRecord(verified.nonce);

  if (
    !storedState ||
    storedState.orgId !== params.orgId ||
    Date.parse(storedState.expiresAt) < Date.now()
  ) {
    throw new DriveConnectorError(
      "OAUTH_STATE_INVALID",
      400,
      "OAuth state was already used or expired. Please try connecting again."
    );
  }

  const oauth2Client = createOAuth2Client(params.requestOrigin);
  const { tokens } = await oauth2Client.getToken({
    code: params.code,
    codeVerifier: storedState.codeVerifier,
  });

  if (!tokens.refresh_token) {
    throw new DriveConnectorError(
      "NO_REFRESH_TOKEN",
      400,
      "Google did not return a refresh token. Please revoke existing access at myaccount.google.com/permissions and reconnect."
    );
  }

  const grantedScopes = (tokens.scope || "").split(/\s+/).filter(Boolean);
  if (!grantedScopes.includes(DRIVE_REQUIRED_SCOPE)) {
    throw new DriveConnectorError(
      "SCOPE_MISSING",
      403,
      "Required Google Drive scope (drive.file) was not granted. Please tick the Google Drive permission checkbox on the Google consent screen and try again."
    );
  }

  oauth2Client.setCredentials(tokens);

  const drive = google.drive({ version: "v3", auth: oauth2Client });
  const aboutRes = await drive.about.get(
    {
      fields: "user(displayName,emailAddress,photoLink,permissionId)",
    },
    { timeout: DRIVE_REQUEST_TIMEOUT_MS }
  );

  const user = aboutRes.data.user;
  const email = user?.emailAddress || "unknown@google.com";
  const displayName = user?.displayName || "Google User";
  const avatarUrl = user?.photoLink || null;
  const googleAccountId = user?.permissionId || email;

  // Ensure default root folder exists if none configured yet (reset if switching Google accounts)
  const existing = await findDriveConnectorByOrg(params.orgId);
  const isSameGoogleAccount = existing?.googleAccountId === googleAccountId;
  let rootFolderId = isSameGoogleAccount ? (existing?.rootFolderId ?? null) : null;
  let rootFolderName = isSameGoogleAccount
    ? (existing?.rootFolderName ?? DEFAULT_ROOT_FOLDER_NAME)
    : DEFAULT_ROOT_FOLDER_NAME;

  if (!rootFolderId) {
    const searchRes = await drive.files.list(
      {
        q: `name = '${DEFAULT_ROOT_FOLDER_NAME}' and 'root' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: "files(id, name)",
        pageSize: 1,
      },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );
    const existingRoot = searchRes.data.files?.[0];
    if (existingRoot?.id) {
      rootFolderId = existingRoot.id;
      rootFolderName = existingRoot.name || DEFAULT_ROOT_FOLDER_NAME;
    } else {
      const createdRoot = await drive.files.create(
        {
          requestBody: {
            name: DEFAULT_ROOT_FOLDER_NAME,
            mimeType: "application/vnd.google-apps.folder",
          },
          fields: "id, name",
        },
        { timeout: DRIVE_REQUEST_TIMEOUT_MS }
      );
      rootFolderId = createdRoot.data.id ?? null;
      rootFolderName = createdRoot.data.name || DEFAULT_ROOT_FOLDER_NAME;
    }
  }

  const saved = await saveEncryptedDriveConnector({
    orgId: params.orgId,
    googleAccountId,
    email,
    displayName,
    avatarUrl,
    grantedScopes,
    refreshToken: tokens.refresh_token,
    rootFolderId,
    rootFolderName,
    rootFolderMode: existing?.rootFolderMode ?? "auto_create",
  });

  await recordDriveAuditEvent({
    orgId: params.orgId,
    action: "connect",
    status: "success",
    message: `Connected Google Drive account ${saved.maskedEmail} with drive.file scope (root: ${saved.rootFolderName}).`,
    metadata: {
      maskedEmail: saved.maskedEmail,
      rootFolderName: saved.rootFolderName,
    },
  });
}

/**
 * Best-effort revocation at Google's OAuth 2.0 revocation endpoint.
 */
export async function revokeGoogleRefreshToken(
  refreshToken: string
): Promise<{ revoked: boolean }> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal: AbortSignal.timeout(DRIVE_REQUEST_TIMEOUT_MS),
      }
    );
    return { revoked: res.ok };
  } catch {
    return { revoked: false };
  }
}
