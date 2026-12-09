import crypto from "crypto";
import {
  getMediaSigningSecret,
  getTokenEncryptionSecret,
} from "@/Backend/Config/env";

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

/**
 * Encrypts a sensitive string (such as a Meta OAuth access token) using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  const key = deriveAesKey(getTokenEncryptionSecret());
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/**
 * Decrypts a secret produced by encryptSecret().
 */
export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }
  const [ivB64, tagB64, encB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(encB64, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Corrupted encrypted secret envelope.");
  }

  const key = deriveAesKey(getTokenEncryptionSecret());
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8"
  );
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateRandomToken(byteLength: number = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

/**
 * Hashes a user password with scrypt + random 16-byte salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexDigest] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexDigest, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Signs a media delivery request so Meta's servers can fetch the media URL within TTL
 * without exposing workspace IDs or requiring browser cookies.
 */
export function signMediaAccess(
  assetId: string,
  ttlSeconds: number = 7200
): { exp: number; sig: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${assetId}.${exp}`;
  const sig = crypto
    .createHmac("sha256", getMediaSigningSecret())
    .update(payload)
    .digest("base64url");
  return { exp, sig };
}

export function verifyMediaAccess(
  assetId: string,
  expStr: string | null,
  sig: string | null
): boolean {
  if (!expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", getMediaSigningSecret())
    .update(`${assetId}.${exp}`)
    .digest("base64url");

  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

