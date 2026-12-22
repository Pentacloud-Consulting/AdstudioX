import crypto from "crypto";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { getCollections } from "@/Backend/DB/models";
import { verifyPassword } from "@/Backend/Security/crypto";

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
  userId?: string;
  workspaceId?: string;
  workspaceName?: string;
}

export interface SessionTokenClaims {
  email: string;
  exp: number;
  userId?: string;
  workspaceId?: string;
  role?: string;
  name?: string;
  company?: string;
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
 * Multi-tenant authentication backed by MongoDB users & workspaces,
 * preserving zero-regression fallback for the default admin account when DB is not configured.
 */
export async function authenticateWorkspaceUser(
  email: string,
  password: string
): Promise<{
  valid: boolean;
  user?: AdminUserProfile;
  claims?: Omit<SessionTokenClaims, "exp">;
  error?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !password) {
    return { valid: false, error: "Email and password are required." };
  }

  if (!isMongoConfigured()) {
    const legacy = authenticateAdminCredentials(normalizedEmail, password);
    if (!legacy.valid || !legacy.user) {
      return legacy;
    }
    return {
      valid: true,
      user: legacy.user,
      claims: {
        email: legacy.user.email,
        name: legacy.user.name,
        role: "owner",
        company: legacy.user.company,
      },
    };
  }

  const { users, workspaces, workspaceMembers } = await getCollections();
  let userDoc = await users.findOne({ email: normalizedEmail });

  // Bootstrap default admin in DB seamlessly if logging in as default admin for the first time
  if (!userDoc && normalizedEmail === ADMIN_EMAIL.toLowerCase()) {
    const legacy = authenticateAdminCredentials(normalizedEmail, password);
    if (!legacy.valid) {
      return { valid: false, error: "Invalid email or password." };
    }
    const { ensureDefaultAdminWorkspace } = await import(
      "@/Backend/Auth/workspaceSession"
    );
    await ensureDefaultAdminWorkspace();
    userDoc = await users.findOne({ email: normalizedEmail });
  }

  if (!userDoc || !userDoc._id || userDoc.status !== "active") {
    return { valid: false, error: "Invalid email or password." };
  }

  let passwordValid = verifyPassword(password, userDoc.passwordHash);
  // Respect ADSTUDIOX_ADMIN_PASSWORD override even if DB record was seeded with default password
  if (
    !passwordValid &&
    normalizedEmail === ADMIN_EMAIL.toLowerCase() &&
    safeCompare(password, ADMIN_PASSWORD)
  ) {
    passwordValid = true;
  }

  if (!passwordValid) {
    return { valid: false, error: "Invalid email or password." };
  }

  const membership = await workspaceMembers.findOne({ userId: userDoc._id });
  if (!membership) {
    return {
      valid: false,
      error: "No workspace is assigned to this user account.",
    };
  }

  const workspace = await workspaces.findOne({ _id: membership.workspaceId });
  if (!workspace || !workspace._id) {
    return { valid: false, error: "Assigned workspace not found." };
  }

  const profile: AdminUserProfile = {
    email: userDoc.email,
    name: userDoc.name,
    role: membership.role,
    company: workspace.name,
    userId: userDoc._id.toHexString(),
    workspaceId: workspace._id.toHexString(),
    workspaceName: workspace.name,
  };

  return {
    valid: true,
    user: profile,
    claims: {
      email: userDoc.email,
      userId: userDoc._id.toHexString(),
      workspaceId: workspace._id.toHexString(),
      role: membership.role,
      name: userDoc.name,
      company: workspace.name,
    },
  };
}

/**
 * Creates an HMAC-SHA256 signed session token with a configurable expiry (defaults to 7 days).
 */
export function createAdminSessionToken(
  emailOrClaims: string | Omit<SessionTokenClaims, "exp">,
  ttlMs: number = 7 * 24 * 60 * 60 * 1000
): string {
  const expiresAt = Date.now() + ttlMs;
  const baseClaims =
    typeof emailOrClaims === "string"
      ? { email: emailOrClaims.toLowerCase() }
      : { ...emailOrClaims, email: emailOrClaims.email.toLowerCase() };

  const payload = Buffer.from(
    JSON.stringify({ ...baseClaims, exp: expiresAt }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function parseSessionTokenClaims(
  token: string | undefined | null
): SessionTokenClaims | null {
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
    ) as Partial<SessionTokenClaims>;

    if (!parsed.exp || Date.now() > parsed.exp || !parsed.email) return null;
    return {
      email: parsed.email,
      exp: parsed.exp,
      userId: parsed.userId,
      workspaceId: parsed.workspaceId,
      role: parsed.role,
      name: parsed.name,
      company: parsed.company,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies the HMAC-SHA256 signature and expiration of a session token.
 */
export function verifyAdminSessionToken(
  token: string | undefined | null
): AdminUserProfile | null {
  const claims = parseSessionTokenClaims(token);
  if (!claims) return null;

  if (claims.userId && claims.workspaceId) {
    return {
      email: claims.email,
      name: claims.name || "Member",
      role: claims.role || "member",
      company: claims.company || "Workspace",
      userId: claims.userId,
      workspaceId: claims.workspaceId,
      workspaceName: claims.company,
    };
  }

  if (claims.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return null;
  return ADMIN_USER_PROFILE;
}
