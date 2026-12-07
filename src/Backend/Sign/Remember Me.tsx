import crypto from "crypto";
import type { NextResponse } from "next/server";

export const REMEMBER_COOKIE_NAME = "adstudiox_remember";
export const REMEMBER_DURATION_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const REMEMBER_DURATION_MS = REMEMBER_DURATION_SECONDS * 1000;
export const SESSION_FALLBACK_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const REMEMBER_SECRET =
  process.env.AUTH_REMEMBER_SECRET ||
  process.env.AUTH_SESSION_SECRET ||
  "adstudiox-pentacloud-remember-me-secret-2026";

function getEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(REMEMBER_SECRET, "utf8").digest();
}

export interface SessionLifetimeOptions {
  tokenTtlMs: number;
  cookieMaxAge?: number;
}

/**
 * Returns session token TTL and cookie persistence options based on Remember Me.
 * - Remembered: 30-day persistent cookie + 30-day token expiry
 * - Not remembered: browser-session cookie (no maxAge) + 12-hour token expiry
 */
export function getSessionOptionsForRememberMe(
  rememberMe: boolean
): SessionLifetimeOptions {
  if (rememberMe) {
    return {
      tokenTtlMs: REMEMBER_DURATION_MS,
      cookieMaxAge: REMEMBER_DURATION_SECONDS,
    };
  }

  return {
    tokenTtlMs: SESSION_FALLBACK_TTL_MS,
  };
}

/**
 * Encrypts the remembered email and expiration with AES-256-GCM.
 */
export function createRememberMeToken(email: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const payload = JSON.stringify({
    email: email.trim().toLowerCase(),
    exp: Date.now() + REMEMBER_DURATION_MS,
  });

  const encrypted = Buffer.concat([
    cipher.update(payload, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/**
 * Decrypts and validates the Remember Me token, returning the email or null.
 */
export function readRememberMeEmail(token?: string | null): string | null {
  if (!token) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [ivB64, tagB64, encryptedB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(encryptedB64, "base64url");

    if (iv.length !== 12 || authTag.length !== 16) return null;

    const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString("utf8");

    const parsed = JSON.parse(decrypted) as { email?: string; exp?: number };
    if (
      !parsed.email ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }

    return parsed.email;
  } catch {
    return null;
  }
}

/**
 * Sets an encrypted HTTP-only Remember Me cookie when enabled, or clears it when disabled.
 */
export function applyRememberMeCookie(
  response: NextResponse,
  email: string,
  rememberMe: boolean,
  isHttps: boolean
): void {
  if (rememberMe) {
    const rememberToken = createRememberMeToken(email);
    response.cookies.set(REMEMBER_COOKIE_NAME, rememberToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: REMEMBER_DURATION_SECONDS,
    });
    return;
  }

  response.cookies.set(REMEMBER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
}
