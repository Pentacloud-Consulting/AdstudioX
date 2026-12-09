import crypto from "crypto";
import type { SharedEncryptedPayload } from "./types";

const ENCRYPTION_KEY_BYTE_LENGTH = 32;
const ENCRYPTION_KEY_VERSION = 1;

const DEV_FALLBACK_KEY = crypto
  .createHash("sha256")
  .update("adstudiox-byos-dev-fallback-key-2026", "utf8")
  .digest();

let warnedMissingDevKey = false;

export class SharedEncryptionError extends Error {
  public readonly kind: "CONFIG" | "INTEGRITY" | "DECRYPT";

  constructor(kind: "CONFIG" | "INTEGRITY" | "DECRYPT", message: string) {
    super(message);
    this.name = "SharedEncryptionError";
    this.kind = kind;
  }
}

function resolveSharedEncryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim();

  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new SharedEncryptionError(
        "CONFIG",
        "Server encryption key is not configured."
      );
    }
    if (!warnedMissingDevKey) {
      warnedMissingDevKey = true;
      console.warn(
        "[adstudioX BYOS] ENCRYPTION_KEY env var is missing; using local dev key."
      );
    }
    return DEV_FALLBACK_KEY;
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const decoded = Buffer.from(raw, "base64");
  if (decoded.length !== ENCRYPTION_KEY_BYTE_LENGTH) {
    throw new SharedEncryptionError(
      "CONFIG",
      "ENCRYPTION_KEY must decode to exactly 32 bytes (base64)."
    );
  }
  return decoded;
}

/**
 * Encrypts a UTF-8 secret string using AES-256-GCM with a fresh random 12-byte IV.
 */
export function encryptSecretString(plaintext: string): SharedEncryptedPayload {
  const key = resolveSharedEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
    keyVersion: ENCRYPTION_KEY_VERSION,
  };
}

/**
 * Decrypts an AES-256-GCM encrypted payload back to UTF-8 plaintext in memory only.
 */
export function decryptSecretString(payload: SharedEncryptedPayload): string {
  const key = resolveSharedEncryptionKey();
  const iv = Buffer.from(payload.iv, "base64");
  const authTag = Buffer.from(payload.authTag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  if (iv.length !== 12 || authTag.length !== 16) {
    throw new SharedEncryptionError(
      "INTEGRITY",
      "Stored connector credentials failed integrity checks."
    );
  }

  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    throw new SharedEncryptionError(
      "DECRYPT",
      "Unable to decrypt stored connector credentials."
    );
  }
}

export function encryptJsonSecret<T>(value: T): SharedEncryptedPayload {
  return encryptSecretString(JSON.stringify(value));
}

export function decryptJsonSecret<T>(payload: SharedEncryptedPayload): T {
  const raw = decryptSecretString(payload);
  return JSON.parse(raw) as T;
}
