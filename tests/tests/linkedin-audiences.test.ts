import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";

import { hashEmail } from "../../src/Backend/lib/crypto/hash";
import { encryptSecret } from "../../src/Backend/Security/crypto";
import {
  addUsersToAudience,
  LinkedInAudienceError,
  syncLinkedInAudienceForClient,
} from "../../src/Backend/lib/linkedin/audiences";
import { createFileLinkedInStore } from "../../src/Backend/lib/linkedin/store";

function withEnv(vars: Record<string, string>, fn: () => Promise<void> | void) {
  return async () => {
    const prev: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(vars)) {
      prev[k] = process.env[k];
      process.env[k] = v;
    }
    try {
      await fn();
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  };
}

test("hashEmail normalizes, hashes with SHA-256, and rejects invalid emails", () => {
  const expected = crypto
    .createHash("sha256")
    .update("alice@example.com", "utf8")
    .digest("hex");

  assert.equal(hashEmail("  ALICE@Example.COM "), expected);
  assert.equal(hashEmail("not-an-email"), null);
  assert.equal(hashEmail("missing-domain@"), null);
  assert.equal(hashEmail("   "), null);
});

test("addUsersToAudience batches elements and parses partial-failure statuses", async () => {
  const originalFetch = globalThis.fetch;
  const bodies: Array<{ elements: Array<{ userIds: Array<{ idValue: string }> }> }> = [];
  let capturedHeaders: Headers | undefined;

  try {
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers);
      const parsed = JSON.parse(String(init?.body)) as {
        elements: Array<{ userIds: Array<{ idValue: string }> }>;
      };
      bodies.push(parsed);

      const statuses: Record<string, { status: number }> = {};
      parsed.elements.forEach((_, idx) => {
        statuses[String(idx)] = { status: idx === 1 ? 400 : 200 };
      });

      return new Response(JSON.stringify({ statuses }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const hashes = ["h1", "h2", "h3", "h4", "h5"];
    const result = await addUsersToAudience(
      "mock-access-token",
      "seg-101",
      hashes,
      "202501",
      { batchSize: 2, sleep: async () => {} }
    );

    assert.equal(capturedHeaders?.get("x-restli-method"), "BATCH_CREATE");
    assert.equal(capturedHeaders?.get("x-restli-protocol-version"), "2.0.0");
    assert.equal(capturedHeaders?.get("linkedin-version"), "202501");
    assert.equal(bodies.length, 3);
    assert.deepEqual(
      bodies.map((b) => b.elements.length),
      [2, 2, 1]
    );
    assert.equal(result.totalSucceeded, 3);
    assert.equal(result.totalFailed, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("addUsersToAudience retries on 429 with backoff and throws rate_limited when exhausted", async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];
  let calls = 0;

  try {
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(JSON.stringify({ message: "Too many requests" }), {
          status: 429,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const ok = await addUsersToAudience("mock-tok", "seg-1", ["h1"], "202501", {
      maxRetries: 2,
      baseDelayMs: 10,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });
    assert.equal(calls, 3);
    assert.deepEqual(delays, [10, 20]);
    assert.equal(ok.totalSucceeded, 1);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: "Rate limit exceeded" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      () =>
        addUsersToAudience("mock-tok", "seg-1", ["h1"], "202501", {
          maxRetries: 1,
          baseDelayMs: 5,
          sleep: async () => {},
        }),
      (err: unknown) =>
        err instanceof LinkedInAudienceError &&
        err.code === "rate_limited" &&
        err.status === 429
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test(
  "syncLinkedInAudienceForClient enforces missing_scope, ad_account_not_found, and zero-retention logs/responses",
  withEnv(
    {
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      TOKEN_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      LINKEDIN_API_VERSION: "202501",
    },
    async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "adstudiox-aud-"));
      const storePath = path.join(tmpDir, "store.json");
      const store = createFileLinkedInStore(storePath);
      const secretToken = "mock-secret-linkedin-token-xyz";
      const rawEmail = "Sensitive.Person@Example.COM";
      const expectedHash = hashEmail(rawEmail)!;

      const originalFetch = globalThis.fetch;
      const originalConsoleError = console.error;
      const loggedMessages: string[] = [];
      console.error = (...args: unknown[]) => {
        loggedMessages.push(args.map(String).join(" "));
      };

      try {
        // 1. Missing rw_dmp_segments scope
        const conn = await store.upsertConnection({
          workspaceId: "client-1",
          appKey: "ads",
          encryptedAccessToken: encryptSecret(secretToken),
          encryptedRefreshToken: null,
          accessTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
          refreshTokenExpiresAt: null,
          grantedScopes: ["r_ads", "rw_ads"],
        });

        await assert.rejects(
          () =>
            syncLinkedInAudienceForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              audienceName: "Test Audience",
              emails: [rawEmail],
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError && err.code === "missing_scope"
        );

        // 2. Grant rw_dmp_segments, but no discovered ad accounts -> ad_account_not_found
        await store.upsertConnection({
          workspaceId: "client-1",
          appKey: "ads",
          encryptedAccessToken: encryptSecret(secretToken),
          encryptedRefreshToken: null,
          accessTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
          refreshTokenExpiresAt: null,
          grantedScopes: ["r_ads", "rw_ads", "rw_dmp_segments"],
        });

        await assert.rejects(
          () =>
            syncLinkedInAudienceForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              audienceName: "Test Audience",
              emails: [rawEmail],
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "ad_account_not_found"
        );

        // 3. Register ad account and mock LinkedIn create + batch users + failure log check
        await store.replaceAdAccountsForConnection(conn.id, "client-1", [
          {
            accountId: "561751222",
            urn: "urn:li:sponsoredAccount:561751222",
            name: "Personal Test Account",
            status: "ON_HOLD",
            currency: "USD",
          },
        ]);

        globalThis.fetch = (async (url: RequestInfo | URL) => {
          const target = String(url);
          if (target.endsWith("/rest/dmpSegments")) {
            return new Response(null, {
              status: 201,
              headers: { "x-restli-id": "seg-999" },
            });
          }
          return new Response(JSON.stringify({}), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }) as typeof fetch;

        const res = await syncLinkedInAudienceForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          audienceName: "Test Audience",
          emails: [rawEmail, "  sensitive.person@example.com ", "bad-email"],
          store,
          addUsersOptions: { sleep: async () => {} },
        });

        assert.equal(res.segmentId, "seg-999");
        assert.equal(res.totalInput, 3);
        assert.equal(res.validHashed, 1);
        assert.equal(res.skippedInvalid, 1);
        assert.equal(res.totalSucceeded, 1);
        assert.equal(res.totalFailed, 0);

        const serializedResponse = JSON.stringify(res);
        assert.equal(serializedResponse.includes(rawEmail), false);
        assert.equal(
          serializedResponse.includes(rawEmail.trim().toLowerCase()),
          false
        );
        assert.equal(serializedResponse.includes(expectedHash), false);
        assert.equal(serializedResponse.includes(secretToken), false);

        // Also check LinkedIn rejection error & logs contain no sensitive data
        globalThis.fetch = (async () =>
          new Response(
            JSON.stringify({ message: "Account is on hold without billing" }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          )) as typeof fetch;

        await assert.rejects(
          () =>
            syncLinkedInAudienceForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              audienceName: "Test Audience",
              emails: [rawEmail],
              store,
            }),
          (err: unknown) => {
            if (!(err instanceof LinkedInAudienceError)) return false;
            assert.equal(err.code, "linkedin_rejected");
            assert.equal(err.message.includes(rawEmail), false);
            assert.equal(err.message.includes(expectedHash), false);
            assert.equal(err.message.includes(secretToken), false);
            return true;
          }
        );

        const allLogs = loggedMessages.join("\n");
        assert.equal(allLogs.includes(rawEmail), false);
        assert.equal(allLogs.includes(expectedHash), false);
        assert.equal(allLogs.includes(secretToken), false);

        // Verify store file itself contains no raw emails or hashes
        const storeText = await fs.readFile(storePath, "utf8");
        assert.equal(storeText.includes(rawEmail), false);
        assert.equal(storeText.includes(expectedHash), false);
      } finally {
        console.error = originalConsoleError;
        globalThis.fetch = originalFetch;
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }
  )
);

test("addUsersToAudience waits and retries while a new segment still answers 404", async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];
  let calls = 0;

  try {
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(
          JSON.stringify({ message: "Could not find DMP segment with ID 79909678" }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const ok = await addUsersToAudience("mock-tok", "79909678", ["h1"], "202601", {
      notFoundDelayMs: 7,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });

    assert.equal(calls, 3);
    assert.deepEqual(delays, [7, 7]);
    assert.equal(ok.totalSucceeded, 1);

    // Still missing after all retries: report LinkedIn's error.
    calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ message: "Could not find DMP segment" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        addUsersToAudience("mock-tok", "79909678", ["h1"], "202601", {
          notFoundRetries: 2,
          sleep: async () => {},
        }),
      (err: unknown) =>
        err instanceof LinkedInAudienceError && err.code === "linkedin_rejected"
    );
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
