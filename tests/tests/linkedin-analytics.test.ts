import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";

import { encryptSecret } from "../../src/Backend/Security/crypto";
import {
  getAdAccountAnalytics,
  getAdAccountAnalyticsForClient,
  LinkedInAnalyticsError,
} from "../../src/Backend/lib/linkedin/analytics";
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

test("getAdAccountAnalytics normalizes partial/string metrics and handles empty elements", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedHeaders: Headers | undefined;

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify({
          elements: [
            {
              impressions: 1200,
              clicks: 45,
              costInLocalCurrency: "18.55",
              dateRange: { start: { year: 2026, month: 12, day: 2 } },
            },
            {
              // Missing clicks & costInLocalCurrency should default to 0
              impressions: 300,
              dateRange: { start: { year: 2026, month: 12, day: 1 } },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const report = await getAdAccountAnalytics(
      "mock-access-token",
      "561751222",
      {
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-07T00:00:00Z"),
        granularity: "DAILY",
        currency: "INR",
      },
      "202501"
    );

    assert.equal(capturedHeaders?.get("authorization"), "Bearer mock-access-token");
    assert.equal(capturedHeaders?.get("linkedin-version"), "202501");
    assert.equal(capturedHeaders?.get("x-restli-protocol-version"), "2.0.0");
    assert.ok(capturedUrl.includes("q=analytics"));
    assert.ok(capturedUrl.includes("pivot=ACCOUNT"));
    assert.ok(capturedUrl.includes("timeGranularity=DAILY"));
    assert.ok(
      capturedUrl.includes(
        "accounts=List(urn%3Ali%3AsponsoredAccount%3A561751222)"
      )
    );

    assert.deepEqual(report.totals, {
      impressions: 1500,
      clicks: 45,
      spend: 18.55,
      currency: "INR",
    });
    assert.deepEqual(report.daily, [
      { date: "2026-12-01", impressions: 300, clicks: 0, spend: 0 },
      { date: "2026-12-02", impressions: 1200, clicks: 45, spend: 18.55 },
    ]);

    // Empty elements -> zeros and empty daily array, null currency when omitted
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ elements: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    const empty = await getAdAccountAnalytics(
      "mock-access-token",
      "561751222",
      {
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-07T00:00:00Z"),
        currency: null,
      },
      "202501"
    );

    assert.deepEqual(empty, {
      totals: { impressions: 0, clicks: 0, spend: 0, currency: null },
      daily: [],
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("getAdAccountAnalytics retries on 429 with backoff and throws rate_limited when exhausted", async () => {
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
      return new Response(JSON.stringify({ elements: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const ok = await getAdAccountAnalytics(
      "mock-tok",
      "561751222",
      {
        startDate: new Date("2026-12-01T00:00:00Z"),
        endDate: new Date("2026-12-07T00:00:00Z"),
        maxRetries: 2,
        baseDelayMs: 10,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
      "202501"
    );
    assert.equal(calls, 3);
    assert.deepEqual(delays, [10, 20]);
    assert.equal(ok.daily.length, 0);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ message: "Rate limit exceeded" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    await assert.rejects(
      () =>
        getAdAccountAnalytics(
          "mock-tok",
          "561751222",
          {
            startDate: new Date("2026-12-01T00:00:00Z"),
            endDate: new Date("2026-12-07T00:00:00Z"),
            maxRetries: 1,
            baseDelayMs: 5,
            sleep: async () => {},
          },
          "202501"
        ),
      (err: unknown) =>
        err instanceof LinkedInAnalyticsError &&
        err.code === "rate_limited" &&
        err.status === 429
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test(
  "getAdAccountAnalyticsForClient enforces missing_scope, ad_account_not_found, and keeps tokens out of logs/responses",
  withEnv(
    {
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      TOKEN_ENCRYPTION_KEY:
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      LINKEDIN_API_VERSION: "202501",
    },
    async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "adstudiox-rep-"));
      const storePath = path.join(tmpDir, "store.json");
      const store = createFileLinkedInStore(storePath);
      const secretToken = "mock-secret-reporting-token-abc";

      const originalFetch = globalThis.fetch;
      const originalConsoleError = console.error;
      const logs: string[] = [];
      console.error = (...args: unknown[]) => {
        logs.push(args.map(String).join(" "));
      };

      try {
        // 1. Missing r_ads_reporting scope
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
            getAdAccountAnalyticsForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              days: 7,
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAnalyticsError && err.code === "missing_scope"
        );

        // 2. Grant r_ads_reporting, but account not discovered -> ad_account_not_found
        await store.upsertConnection({
          workspaceId: "client-1",
          appKey: "ads",
          encryptedAccessToken: encryptSecret(secretToken),
          encryptedRefreshToken: null,
          accessTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
          refreshTokenExpiresAt: null,
          grantedScopes: ["r_ads", "rw_ads", "r_ads_reporting"],
        });

        await assert.rejects(
          () =>
            getAdAccountAnalyticsForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              days: 7,
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAnalyticsError &&
            err.code === "ad_account_not_found"
        );

        // 3. Register ad account and verify stored currency is used & no token leaks on error or success
        await store.replaceAdAccountsForConnection(conn.id, "client-1", [
          {
            accountId: "561751222",
            urn: "urn:li:sponsoredAccount:561751222",
            name: "Personal Test Account",
            status: "ON_HOLD",
            currency: "USD",
          },
        ]);

        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ elements: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })) as typeof fetch;

        const okReport = await getAdAccountAnalyticsForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          days: 7,
          store,
        });
        assert.equal(okReport.totals.currency, "USD");
        assert.equal(JSON.stringify(okReport).includes(secretToken), false);

        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ message: "Reporting unavailable" }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
          })) as typeof fetch;

        await assert.rejects(
          () =>
            getAdAccountAnalyticsForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              days: 30,
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAnalyticsError &&
            err.code === "linkedin_rejected" &&
            !err.message.includes(secretToken)
        );

        assert.equal(logs.join("\n").includes(secretToken), false);
      } finally {
        console.error = originalConsoleError;
        globalThis.fetch = originalFetch;
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }
  )
);
