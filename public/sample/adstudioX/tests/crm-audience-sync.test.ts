import { describe, expect, it } from "vitest";
import crypto from "crypto";
import { hashEmailsInMemory } from "@/Backend/CRM/sync.service";

describe("CRM Zero-Retention Email Hashing", () => {
  it("normalizes, SHA-256 hashes, deduplicates, and skips invalid emails", () => {
    const raw = [
      "Alice@Example.com",
      "  alice@example.com  ",
      "bob@test.org",
      "not-an-email",
      "",
      "   ",
    ];

    const result = hashEmailsInMemory(raw);

    const expectedAlice = crypto
      .createHash("sha256")
      .update("alice@example.com")
      .digest("hex");
    const expectedBob = crypto
      .createHash("sha256")
      .update("bob@test.org")
      .digest("hex");

    expect(result.hashes).toEqual([expectedAlice, expectedBob]);
    expect(result.skippedInvalid).toBe(3);

    // Ensure no raw email strings appear anywhere in the output
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("alice@example.com");
    expect(serialized).not.toContain("bob@test.org");
    expect(serialized).not.toContain("@");
  });

  it("returns empty hashes when all inputs are invalid", () => {
    const result = hashEmailsInMemory(["", "invalid", "@missinglocal"]);
    expect(result.hashes).toEqual([]);
    expect(result.skippedInvalid).toBe(3);
  });

  it("handles an empty input array", () => {
    const result = hashEmailsInMemory([]);
    expect(result.hashes).toEqual([]);
    expect(result.skippedInvalid).toBe(0);
  });
});

