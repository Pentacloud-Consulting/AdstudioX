import crypto from "crypto";
import {
  decryptSecretString,
  encryptSecretString,
  SharedEncryptionError,
} from "../../Storage/shared/encryption.service";

/**
 * Encrypts a sensitive OAuth token using AES-256-GCM.
 * Format: <iv_base64url>.<authTag_base64url>.<ciphertext_base64url>
 */
export function encryptToken(plaintext: string): string {
  if (!plaintext) {
    throw new Error("Cannot encrypt an empty token.");
  }

  const encrypted = encryptSecretString(plaintext);

  return [
    Buffer.from(encrypted.iv, "base64").toString("base64url"),
    Buffer.from(encrypted.authTag, "base64").toString("base64url"),
    Buffer.from(encrypted.ciphertext, "base64").toString("base64url"),
  ].join(".");
}

/**
 * Decrypts new tokens with ENCRYPTION_KEY and falls back to the legacy key
 * only for ciphertexts created before the shared vault encryption migration.
 */
export function decryptToken(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format.");
  }

  const [iv, authTag, ciphertext] = parts.map((part) =>
    Buffer.from(part, "base64url").toString("base64")
  );

  try {
    return decryptSecretString({ iv, authTag, ciphertext, keyVersion: 1 });
  } catch (error) {
    const legacyKey = process.env.TOKEN_ENCRYPTION_KEY?.trim();
    if (!(error instanceof SharedEncryptionError) || !legacyKey) {
      throw error;
    }

    try {
      const [legacyIv, legacyAuthTag, legacyCiphertext] = parts.map((part) =>
        Buffer.from(part, "base64url")
      );
      if (legacyIv.length !== 12 || legacyAuthTag.length !== 16) {
        throw new Error("Invalid encrypted token metadata.");
      }

      const key = crypto
        .createHash("sha256")
        .update(legacyKey, "utf8")
        .digest();
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, legacyIv);
      decipher.setAuthTag(legacyAuthTag);
      return Buffer.concat([
        decipher.update(legacyCiphertext),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      throw new SharedEncryptionError(
        "DECRYPT",
        "Unable to decrypt stored LinkedIn token."
      );
    }
  }
}
