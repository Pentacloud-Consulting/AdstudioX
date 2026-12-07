import crypto from "crypto";

export const SESSION_COOKIE_NAME = "adstudiox_session";

const ADMIN_EMAIL = "admin@pentacloud.com";
const ADMIN_PASSWORD =
  process.env.ADSTUDIOX_ADMIN_PASSWORD || "Pentacloud@2026";
const SESSION_SECRET =
  process.env.ADSTUDIOX_SESSION_SECRET ||
  "adstudiox-pentalcloud-byos-session-secret-2026";

export interface AdminUserProfile {
  email: string;
  name: string;
  role: string;
  company: string;
}

export const ADMIN_USER_PROFILE: AdminUserProfile = {
  email: ADMIN_EMAIL,
  name: "Admin",
  role: "Workspace Administrator",
  company: "Pentalcloud Consulting",
};

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validates admin login credentials against the configured Pentalcloud admin account.
 */
export function authenticateAdminCredentials(
  email: string,
  password: string
): { valid: boolean; user?: AdminUserProfile; error?: string } {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return { valid: false, error: "Email and password are required." };
  }

  const emailMatches = safeCompare(normalizedEmail, ADMIN_EMAIL.toLowerCase());
  const passwordMatches = safeCompare(password, ADMIN_PASSWORD);

  if (!emailMatches || !passwordMatches) {
    return { valid: false, error: "Invalid email or password." };
  }

  return { valid: true, user: ADMIN_USER_PROFILE };
}

/**
 * Creates an HMAC-SHA256 signed session token with a configurable expiry (defaults to 7 days).
 */
export function createAdminSessionToken(
  email: string,
  ttlMs: number = 7 * 24 * 60 * 60 * 1000
): string {
  const expiresAt = Date.now() + ttlMs;
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp: expiresAt }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

/**
 * Verifies the HMAC-SHA256 signature and expiration of a session token.
 */
export function verifyAdminSessionToken(
  token: string | undefined | null
): AdminUserProfile | null {
  if (!token || !token.includes(".")) return null;

  const [payload, providedSig] = token.split(".");
  if (!payload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");

  if (!safeCompare(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };

    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return null;

    return ADMIN_USER_PROFILE;
  } catch {
    return null;
  }
}
