import crypto from "crypto";

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes (trim + lowercase) and SHA-256 hashes an email address in memory.
 * Returns null for invalid email inputs. Never logs raw emails or hashes.
 */
export function hashEmail(email: string): string | null {
  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  if (!normalized || !BASIC_EMAIL_REGEX.test(normalized)) {
    return null;
  }

  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}
