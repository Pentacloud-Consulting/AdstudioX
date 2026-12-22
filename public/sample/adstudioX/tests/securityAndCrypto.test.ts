import { describe, expect, it, vi } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  signMediaAccess,
  verifyMediaAccess,
  verifyPassword,
} from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";
import {
  authenticateAdminCredentials,
  createAdminSessionToken,
  parseSessionTokenClaims,
  verifyAdminSessionToken,
} from "@/Backend/Sign/Login Backend";

describe("Security, Crypto & Existing Auth Regression", () => {
  it("encrypts and decrypts Meta access tokens via AES-256-GCM and rejects tampering", () => {
    const rawToken = "EAAGm0PX4ZCpsBA_test_secret_token_12345";
    const encrypted = encryptSecret(rawToken);
    expect(encrypted).not.toContain(rawToken);
    expect(decryptSecret(encrypted)).toBe(rawToken);

    const parts = encrypted.split(".");
    const tampered = `${parts[0]}.${parts[1]}.tampered${parts[2].slice(8)}`;
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("hashes and verifies user passwords using scrypt", () => {
    const hash = hashPassword("ClientSecret@2026");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPassword("ClientSecret@2026", hash)).toBe(true);
    expect(verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("signs and verifies media URLs and rejects expired or tampered signatures", () => {
    const { exp, sig } = signMediaAccess("6750a1b2c3d4e5f60718293a", 120);
    expect(verifyMediaAccess("6750a1b2c3d4e5f60718293a", String(exp), sig)).toBe(
      true
    );
    expect(
      verifyMediaAccess("6750a1b2c3d4e5f60718293b", String(exp), sig)
    ).toBe(false);
    expect(
      verifyMediaAccess("6750a1b2c3d4e5f60718293a", String(exp - 999999), sig)
    ).toBe(false);
  });

  it("redacts sensitive keys in structured server logs", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    safeLog("info", "test.redaction", {
      workspaceId: "ws_123",
      accessToken: "secret_token_should_not_appear",
      appSecret: "super_secret_app_key",
      nested: { password: "my_password" },
    });
    const logged = spy.mock.calls[0]?.[0] as string;
    expect(logged).toContain("ws_123");
    expect(logged).not.toContain("secret_token_should_not_appear");
    expect(logged).not.toContain("super_secret_app_key");
    expect(logged).not.toContain("my_password");
    expect(logged).toContain("[REDACTED]");
    spy.mockRestore();
  });

  it("preserves legacy admin authentication and supports multi-tenant workspace claims", () => {
    const authRes = authenticateAdminCredentials(
      "admin@pentacloud.com",
      process.env.ADSTUDIOX_ADMIN_PASSWORD || "Pentacloud@2026"
    );
    expect(authRes.valid).toBe(true);

    const legacyToken = createAdminSessionToken("admin@pentacloud.com");
    expect(verifyAdminSessionToken(legacyToken)?.email).toBe(
      "admin@pentacloud.com"
    );

    const tenantToken = createAdminSessionToken({
      email: "owner@clienta.com",
      userId: "user_a",
      workspaceId: "ws_a",
      role: "owner",
      name: "Client A",
      company: "Client A Media",
    });
    const claims = parseSessionTokenClaims(tenantToken);
    expect(claims?.workspaceId).toBe("ws_a");
    expect(claims?.userId).toBe("user_a");
    expect(verifyAdminSessionToken(tenantToken)?.workspaceId).toBe("ws_a");
  });
});

