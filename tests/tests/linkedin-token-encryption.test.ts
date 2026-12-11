import crypto from "node:crypto";
import assert from "node:assert/strict";
import { test } from "vitest";
import { decryptToken, encryptToken } from "../../src/Backend/lib/crypto/tokens";

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("LinkedIn tokens use ENCRYPTION_KEY for new ciphertext", () => {
  const previousEncryptionKey = process.env.ENCRYPTION_KEY;
  const previousLegacyKey = process.env.TOKEN_ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 31).toString("base64");
  process.env.TOKEN_ENCRYPTION_KEY = "legacy-test-only";

  try {
    const encrypted = encryptToken("access-token-test");
    assert.equal(decryptToken(encrypted), "access-token-test");
  } finally {
    restoreEnv("ENCRYPTION_KEY", previousEncryptionKey);
    restoreEnv("TOKEN_ENCRYPTION_KEY", previousLegacyKey);
  }
});

test("LinkedIn tokens decrypt legacy ciphertext with TOKEN_ENCRYPTION_KEY", () => {
  const previousEncryptionKey = process.env.ENCRYPTION_KEY;
  const previousLegacyKey = process.env.TOKEN_ENCRYPTION_KEY;
  const legacyKey = "legacy-test-only";
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 32).toString("base64");
  process.env.TOKEN_ENCRYPTION_KEY = legacyKey;

  try {
    const iv = crypto.randomBytes(12);
    const key = crypto.createHash("sha256").update(legacyKey, "utf8").digest();
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update("legacy-access-token-test", "utf8"),
      cipher.final(),
    ]);
    const legacyPayload = [
      iv.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      encrypted.toString("base64url"),
    ].join(".");

    assert.equal(decryptToken(legacyPayload), "legacy-access-token-test");
  } finally {
    restoreEnv("ENCRYPTION_KEY", previousEncryptionKey);
    restoreEnv("TOKEN_ENCRYPTION_KEY", previousLegacyKey);
  }
});
