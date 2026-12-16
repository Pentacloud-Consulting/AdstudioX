import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";

import { parseCsv, toCsv } from "../../src/Backend/lib/csv";
import { hashEmail } from "../../src/Backend/lib/crypto/hash";
import { encryptSecret } from "../../src/Backend/Security/crypto";
import {
  addCompaniesChunkForClient,
  addCompaniesToAudience,
  addUsersChunkForClient,
  createAudienceForClient,
  LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS,
  LINKEDIN_COMPANY_SEGMENT_TYPE,
  LinkedInAudienceError,
  listAudiencesForClient,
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

test("parseCsv and toCsv handle BOM, CRLF/LF, and quoted commas/quotes", () => {
  const input =
    '\uFEFFemail,note\r\n"alice@example.com","Hello, ""World"""\n"bob@example.com","Line 2"\r\n';
  const parsed = parseCsv(input);
  assert.deepEqual(parsed.headers, ["email", "note"]);
  assert.deepEqual(parsed.rows, [
    ["alice@example.com", 'Hello, "World"'],
    ["bob@example.com", "Line 2"],
  ]);

  const out = toCsv(["name", "note"], [["Test", 'A, "B"']]);
  assert.equal(out, 'name,note\r\nTest,"A, ""B"""\r\n');
});

test(
  "chunked contact list, ABM company list, list audiences, caps, and zero-retention",
  withEnv(
    {
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      TOKEN_ENCRYPTION_KEY:
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      LINKEDIN_API_VERSION: "202501",
    },
    async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "adstudiox-bld-"));
      const storePath = path.join(tmpDir, "store.json");
      const store = createFileLinkedInStore(storePath);
      const secretToken = "mock-builder-secret-token";
      const secretEmail = "Private.Lead@Example.COM";
      const secretCompany = "Secret Target Corp";
      const secretDomain = "secret-target.example.com";

      const originalFetch = globalThis.fetch;
      const originalConsoleError = console.error;
      const logs: string[] = [];
      console.error = (...args: unknown[]) => {
        logs.push(args.map(String).join(" "));
      };

      try {
        // Unsupported type
        await assert.rejects(
          () =>
            createAudienceForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              audienceName: "Bad Type",
              audienceType: "lookalike",
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "unsupported_type"
        );

        const conn = await store.upsertConnection({
          workspaceId: "client-1",
          appKey: "ads",
          encryptedAccessToken: encryptSecret(secretToken),
          encryptedRefreshToken: null,
          accessTokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
          refreshTokenExpiresAt: null,
          grantedScopes: ["r_ads", "rw_ads", "rw_dmp_segments"],
        });

        await store.replaceAdAccountsForConnection(conn.id, "client-1", [
          {
            accountId: "561751222",
            urn: "urn:li:sponsoredAccount:561751222",
            name: "Personal Test Account",
            status: "ON_HOLD",
            currency: "USD",
          },
        ]);

        let segCounter = 0;
        let sawCompaniesBatchHeader = false;
        const createPayloads: Array<Record<string, unknown>> = [];
        globalThis.fetch = (async (
          url: RequestInfo | URL,
          init?: RequestInit
        ) => {
          const target = String(url);
          const headers = new Headers(init?.headers);

          if (
            target.endsWith("/rest/dmpSegments") &&
            init?.method === "POST"
          ) {
            segCounter += 1;
            createPayloads.push(
              JSON.parse(String(init?.body)) as Record<string, unknown>
            );
            return new Response(null, {
              status: 201,
              headers: { "x-restli-id": `seg-${segCounter}` },
            });
          }
          if (target.includes("/companies")) {
            sawCompaniesBatchHeader =
              headers.get("x-restli-method") === "BATCH_CREATE";
            return new Response(JSON.stringify({}), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (target.includes("/users")) {
            return new Response(JSON.stringify({}), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (target.includes("q=account")) {
            return new Response(
              JSON.stringify({
                elements: [
                  {
                    id: "seg-1",
                    name: "Contacts Seed",
                    type: "USER",
                    approximateMemberCount: 420,
                    created: 1700000000000,
                    destinations: [{ status: "READY" }],
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response("Not found", { status: 404 });
        }) as typeof fetch;

        // 1. Contact list chunked create + add-users + cap enforcement
        const createdUsers = await createAudienceForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          audienceName: "Contacts Seed",
          audienceType: "contact_list",
          store,
        });
        assert.equal(createdUsers.segmentId, "seg-1");

        const chunk1 = await addUsersChunkForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          segmentId: "seg-1",
          emails: [secretEmail, "bad-row"],
          store,
          chunkSize: 2,
          maxTotal: 3,
          addUsersOptions: { sleep: async () => {} },
        });
        assert.deepEqual(chunk1, {
          received: 2,
          valid: 1,
          skippedInvalid: 1,
          succeeded: 1,
          failed: 0,
        });

        // Exceeds cumulative maxTotal (2 + 2 > 3)
        await assert.rejects(
          () =>
            addUsersChunkForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              segmentId: "seg-1",
              emails: ["a@example.com", "b@example.com"],
              store,
              chunkSize: 2,
              maxTotal: 3,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "invalid_request"
        );

        // Wrong account -> segment_not_found
        await assert.rejects(
          () =>
            addUsersChunkForClient({
              workspaceId: "client-1",
              adAccountId: "999999",
              segmentId: "seg-1",
              emails: ["a@example.com"],
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "ad_account_not_found"
        );

        // 2. Company list (ABM) create + add-companies
        const createdCompanies = await createAudienceForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          audienceName: "ABM Target List",
          audienceType: "company_list",
          store,
        });
        assert.equal(createdCompanies.segmentId, "seg-2");

        const companyChunk = await addCompaniesChunkForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          segmentId: "seg-2",
          companies: [
            { companyName: secretCompany, companyWebsiteDomain: secretDomain },
            {},
          ],
          store,
          chunkSize: 10,
          maxTotal: 100,
          addCompaniesOptions: { sleep: async () => {} },
        });
        assert.equal(sawCompaniesBatchHeader, true);
        assert.deepEqual(companyChunk, {
          received: 2,
          valid: 1,
          skippedInvalid: 1,
          succeeded: 1,
          failed: 0,
        });

        // 3. List audiences
        const listed = await listAudiencesForClient({
          workspaceId: "client-1",
          adAccountId: "561751222",
          store,
        });
        assert.equal(listed.audiences.length, 1);
        assert.equal(listed.audiences[0].status, "READY");
        assert.equal(listed.audiences[0].approximateSize, 420);

        // 4. Verify contact_list omits type while company_list sets type="COMPANY"
        assert.equal(createPayloads.length, 2);
        assert.equal("type" in createPayloads[0], false);
        assert.equal(createPayloads[1].type, LINKEDIN_COMPANY_SEGMENT_TYPE);

        // 5. Error message surfacing for create, add-users, add-companies, and list
        globalThis.fetch = (async () => {
          throw new Error("ECONNRESET");
        }) as typeof fetch;

        await assert.rejects(
          () =>
            createAudienceForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              audienceName: "Net Err",
              audienceType: "contact_list",
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "linkedin_rejected" &&
            err.message.includes("ECONNRESET")
        );

        await assert.rejects(
          () =>
            listAudiencesForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "linkedin_rejected" &&
            err.message.includes("ECONNRESET")
        );

        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ message: "Invalid segment payload" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          })) as typeof fetch;

        await assert.rejects(
          () =>
            addUsersChunkForClient({
              workspaceId: "client-1",
              adAccountId: "561751222",
              segmentId: "seg-1",
              emails: ["x@example.com"],
              store,
            }),
          (err: unknown) =>
            err instanceof LinkedInAudienceError &&
            err.code === "linkedin_rejected" &&
            err.message.includes("400") &&
            err.message.includes("Invalid segment payload")
        );

        // 6. Zero-retention proof across store file & logs
        const storeText = await fs.readFile(storePath, "utf8");
        const emailHash = hashEmail(secretEmail)!;
        assert.equal(storeText.includes(secretEmail), false);
        assert.equal(storeText.includes(emailHash), false);
        assert.equal(storeText.includes(secretCompany), false);
        assert.equal(storeText.includes(secretDomain), false);
        assert.equal(storeText.includes(secretToken), false);
        assert.equal(logs.join("\n").includes(secretEmail), false);
        assert.equal(logs.join("\n").includes(secretCompany), false);
        assert.equal(logs.join("\n").includes(secretToken), false);
      } finally {
        console.error = originalConsoleError;
        globalThis.fetch = originalFetch;
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }
  )
);

test("addCompaniesToAudience retries 404 up to 3 times with 5s injectable backoff", async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];
  let calls = 0;

  try {
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls <= 3) {
        return new Response(
          JSON.stringify({
            message: "Could not find DMP segment with ID 79885963",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const ok = await addCompaniesToAudience(
      "mock-tok",
      "79885963",
      [{ companyName: "Acme Corp" }],
      "202501",
      {
        sleep: async (ms) => {
          delays.push(ms);
        },
      }
    );

    assert.equal(calls, 4);
    assert.deepEqual(delays, [
      LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS,
      LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS,
      LINKEDIN_COMPANY_NOT_FOUND_BACKOFF_MS,
    ]);
    assert.equal(ok.totalSucceeded, 1);

    // Exhausting all 3 retries surfaces 404 message
    calls = 0;
    delays.length = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ message: "Could not find DMP segment with ID 79885963" }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await assert.rejects(
      () =>
        addCompaniesToAudience(
          "mock-tok",
          "79885963",
          [{ companyName: "Acme Corp" }],
          "202501",
          {
            sleep: async (ms) => {
              delays.push(ms);
            },
          }
        ),
      (err: unknown) =>
        err instanceof LinkedInAudienceError &&
        err.code === "linkedin_rejected" &&
        err.message.includes("404") &&
        err.message.includes("Could not find DMP segment with ID 79885963")
    );
    assert.equal(calls, 4);
    assert.equal(delays.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
