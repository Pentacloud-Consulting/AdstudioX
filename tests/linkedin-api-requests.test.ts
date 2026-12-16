/**
 * Checks the exact HTTP requests AdStudioX sends to LinkedIn for Community Management
 * (Page discovery, posts, images, comments, reactions) and Matched Audiences
 * (segment create, company list upload), against LinkedIn's Marketing API docs.
 * Network is mocked: these tests prove request shape, not live LinkedIn behaviour.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Captures the filter the MongoDB store uses to pick tokens for the Day-45 refresh.
let capturedRefreshFilter: Record<string, unknown> | null = null;
vi.mock("@/Backend/DB/linkedinModels", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/Backend/DB/linkedinModels")>();
  return {
    ...actual,
    getLinkedInCollections: async () => ({
      linkedinConnections: {
        find: (filter: Record<string, unknown>) => {
          capturedRefreshFilter = filter;
          return { sort: () => ({ limit: () => ({ toArray: async () => [] }) }) };
        },
      },
    }),
  };
});

import {
  createOrganizationPost,
  createPostComment,
  createReactionOnTarget,
  deleteOrganizationPost,
  deletePostComment,
  deleteReactionOnTarget,
  getAdministeredOrganizations,
  LinkedInCommunityError,
  updateOrganizationPost,
  updatePostComment,
  type UsageTrackerLike,
} from "@/Backend/lib/linkedin/community";
import {
  addCompaniesToAudience,
  createAudience,
} from "@/Backend/lib/linkedin/audiences";
import { mongoLinkedInStore } from "@/Backend/lib/linkedin/mongo-store";

const VERSION = "202601";
const ORG = "urn:li:organization:12345";
const POST = "urn:li:share:777";

const tracker: UsageTrackerLike = {
  canMakeNonEssentialCall: () => true,
  recordCall: () => undefined,
};

interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

let calls: Call[] = [];
let responder: (url: string, init: RequestInit) => Response;
const prevFetch = globalThis.fetch;

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    ...init,
  });
}

beforeEach(() => {
  calls = [];
  responder = () => new Response(null, { status: 201 });
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    let body: unknown = init.body;
    if (typeof init.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body,
    });
    return responder(url, init);
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = prevFetch;
});

function expectRestHeaders(call: Call) {
  expect(call.headers.get("authorization")).toBe("Bearer tok");
  expect(call.headers.get("linkedin-version")).toBe(VERSION);
  expect(call.headers.get("x-restli-protocol-version")).toBe("2.0.0");
}

describe("Company Page discovery", () => {
  it("reads organizationAcls, dedupes Pages, and looks up each Page name", async () => {
    responder = (url) => {
      if (url.includes("organizationAcls")) {
        return json({
          elements: [
            { organization: ORG, role: "ADMINISTRATOR", state: "APPROVED" },
            { organization: ORG, role: "CONTENT_ADMINISTRATOR" },
            { organization: "urn:li:organization:999", role: "ADMINISTRATOR" },
          ],
        });
      }
      if (url.endsWith("/12345")) {
        return json({ localizedName: "Pentalcloud", vanityName: "pentalcloud" });
      }
      return new Response("not found", { status: 404 });
    };

    const pages = await getAdministeredOrganizations("tok", VERSION, tracker);

    expect(calls[0].url).toContain("/rest/organizationAcls?q=roleAssignee");
    expectRestHeaders(calls[0]);
    expect(pages).toHaveLength(2);
    expect(pages[0]).toMatchObject({
      organizationId: "12345",
      name: "Pentalcloud",
      vanityName: "pentalcloud",
      role: "ADMINISTRATOR",
    });
    // Lookup failure falls back to a generic name instead of failing the connect.
    expect(pages[1].name).toBe("Company Page 999");
  });
});

describe("Posts API", () => {
  it("publishes a text post as the Page and returns the post URN from x-restli-id", async () => {
    responder = () =>
      new Response(null, { status: 201, headers: { "x-restli-id": POST } });

    const res = await createOrganizationPost(
      "tok",
      ORG,
      { commentary: "Hello #AdStudioX (launch)", asDraft: false },
      VERSION,
      tracker
    );

    expect(res).toEqual({ postUrn: POST, status: "PUBLISHED" });
    const call = calls[0];
    expect(call.url).toBe("https://api.linkedin.com/rest/posts");
    expect(call.method).toBe("POST");
    expectRestHeaders(call);
    expect(call.body).toMatchObject({
      author: ORG,
      visibility: "PUBLIC",
      lifecycleState: "PUBLISHED",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      isReshareDisabledByAuthor: false,
    });
    // Little Text format: reserved chars escaped, hashtag kept.
    expect((call.body as { commentary: string }).commentary).toBe(
      "Hello #AdStudioX \\(launch\\)"
    );
  });

  it("creates a draft unless publishing is explicitly requested", async () => {
    responder = () =>
      new Response(null, { status: 201, headers: { "x-restli-id": POST } });
    const res = await createOrganizationPost("tok", ORG, { commentary: "Draft" }, VERSION, tracker);
    expect(res.status).toBe("DRAFT");
    expect((calls[0].body as { lifecycleState: string }).lifecycleState).toBe("DRAFT");
  });

  it("uploads an image (initializeUpload -> PUT) and attaches it as content.media", async () => {
    responder = (url) => {
      if (url.includes("action=initializeUpload")) {
        return json({
          value: {
            uploadUrl: "https://www.linkedin.com/dms-uploads/abc",
            image: "urn:li:image:C1",
          },
        });
      }
      if (url.startsWith("https://www.linkedin.com/dms-uploads/")) {
        return new Response(null, { status: 201 });
      }
      return new Response(null, { status: 201, headers: { "x-restli-id": POST } });
    };

    await createOrganizationPost(
      "tok",
      ORG,
      {
        commentary: "With image",
        asDraft: false,
        images: [{ mimeType: "image/png", bytes: new Uint8Array([1, 2, 3]) }],
      },
      VERSION,
      tracker
    );

    expect(calls.map((c) => c.method)).toEqual(["POST", "PUT", "POST"]);
    expect(calls[0].body).toEqual({ initializeUploadRequest: { owner: ORG } });
    expect(calls[1].url).toBe("https://www.linkedin.com/dms-uploads/abc");
    expect(calls[1].headers.get("content-type")).toBe("image/png");
    expect(calls[2].body).toMatchObject({ content: { media: { id: "urn:li:image:C1" } } });
  });

  it("uses content.multiImage for 2+ images and rejects unsupported formats", async () => {
    let n = 0;
    responder = (url) => {
      if (url.includes("action=initializeUpload")) {
        n += 1;
        return json({ value: { uploadUrl: `https://up/${n}`, image: `urn:li:image:I${n}` } });
      }
      if (url.startsWith("https://up/")) return new Response(null, { status: 201 });
      return new Response(null, { status: 201, headers: { "x-restli-id": POST } });
    };
    const img = { mimeType: "image/jpeg", bytes: new Uint8Array([9]) };
    await createOrganizationPost(
      "tok",
      ORG,
      { commentary: "Two", asDraft: false, images: [img, img] },
      VERSION,
      tracker
    );
    expect(calls.at(-1)?.body).toMatchObject({
      content: { multiImage: { images: [{ id: "urn:li:image:I1" }, { id: "urn:li:image:I2" }] } },
    });

    calls = [];
    await expect(
      createOrganizationPost(
        "tok",
        ORG,
        { commentary: "x", images: [{ mimeType: "image/webp", bytes: new Uint8Array([1]) }] },
        VERSION,
        tracker
      )
    ).rejects.toBeInstanceOf(LinkedInCommunityError);
    expect(calls).toHaveLength(0);
  });

  it("requires a title for article posts (LinkedIn does not scrape links)", async () => {
    await expect(
      createOrganizationPost(
        "tok",
        ORG,
        { commentary: "Read this", article: { source: "https://adstudiox.com/blog" } },
        VERSION,
        tracker
      )
    ).rejects.toThrow(/title is required/i);
    expect(calls).toHaveLength(0);

    responder = () =>
      new Response(null, { status: 201, headers: { "x-restli-id": POST } });
    await createOrganizationPost(
      "tok",
      ORG,
      {
        commentary: "Read this",
        asDraft: false,
        article: { source: "https://adstudiox.com/blog", title: "Our launch" },
      },
      VERSION,
      tracker
    );
    expect(calls[0].body).toMatchObject({
      content: { article: { source: "https://adstudiox.com/blog", title: "Our launch" } },
    });
  });

  it("builds poll content and validates 2-4 options", async () => {
    responder = () =>
      new Response(null, { status: 201, headers: { "x-restli-id": POST } });
    await createOrganizationPost(
      "tok",
      ORG,
      {
        commentary: "Vote",
        asDraft: false,
        poll: { question: "Best channel?", options: ["LinkedIn", "Meta"], duration: "THREE_DAYS" },
      },
      VERSION,
      tracker
    );
    expect(calls[0].body).toMatchObject({
      content: {
        poll: {
          question: "Best channel?",
          options: [{ text: "LinkedIn" }, { text: "Meta" }],
          settings: { duration: "THREE_DAYS" },
        },
      },
    });

    await expect(
      createOrganizationPost(
        "tok",
        ORG,
        { commentary: "Vote", poll: { question: "Q?", options: ["only one"], duration: "ONE_DAY" } },
        VERSION,
        tracker
      )
    ).rejects.toThrow(/2 to 4 options/);
  });

  it("edits with PARTIAL_UPDATE and deletes with the encoded post URN", async () => {
    responder = () => new Response(null, { status: 204 });
    await updateOrganizationPost("tok", POST, { commentary: "Edited" }, VERSION, tracker);
    await deleteOrganizationPost("tok", POST, VERSION, tracker);

    const encoded = encodeURIComponent(POST);
    expect(calls[0].url).toBe(`https://api.linkedin.com/rest/posts/${encoded}`);
    expect(calls[0].headers.get("x-restli-method")).toBe("PARTIAL_UPDATE");
    expect(calls[0].body).toEqual({ patch: { $set: { commentary: "Edited" } } });
    expect(calls[1].method).toBe("DELETE");
    expect(calls[1].url).toBe(`https://api.linkedin.com/rest/posts/${encoded}`);
  });

  it("maps LinkedIn 429 to rate_limited and other errors to linkedin_rejected", async () => {
    responder = () => json({ message: "Too many" }, { status: 429 });
    await expect(
      createOrganizationPost("tok", ORG, { commentary: "x" }, VERSION, tracker)
    ).rejects.toMatchObject({ code: "rate_limited", status: 429 });

    responder = () => json({ message: "Bad author" }, { status: 403 });
    await expect(
      createOrganizationPost("tok", ORG, { commentary: "x" }, VERSION, tracker)
    ).rejects.toMatchObject({ code: "linkedin_rejected" });
  });
});

describe("Comments and reactions", () => {
  it("replies as the Page with actor, object, message and parentComment", async () => {
    responder = () =>
      new Response(null, { status: 201, headers: { "x-restli-id": "urn:li:comment:(urn:li:activity:1,2)" } });
    const res = await createPostComment(
      "tok",
      ORG,
      POST,
      "  Thanks!  ",
      "urn:li:comment:(urn:li:activity:1,1)",
      VERSION,
      tracker
    );
    expect(res.commentUrn).toBe("urn:li:comment:(urn:li:activity:1,2)");
    expect(calls[0].url).toBe(
      `https://api.linkedin.com/rest/socialActions/${encodeURIComponent(POST)}/comments`
    );
    expect(calls[0].body).toEqual({
      actor: ORG,
      object: POST,
      message: { text: "Thanks!" },
      parentComment: "urn:li:comment:(urn:li:activity:1,1)",
    });
  });

  it("edits a Page comment with ?actor= (required when the comment is the organization's)", async () => {
    responder = () => new Response(null, { status: 204 });
    await updatePostComment("tok", ORG, POST, "42", "Fixed typo", VERSION, tracker);
    expect(calls[0].url).toBe(
      `https://api.linkedin.com/rest/socialActions/${encodeURIComponent(POST)}/comments/42?actor=${encodeURIComponent(ORG)}`
    );
    expect(calls[0].headers.get("x-restli-method")).toBe("PARTIAL_UPDATE");
    expect(calls[0].body).toEqual({ patch: { message: { $set: { text: "Fixed typo" } } } });
  });

  it("deletes a Page comment with ?actor=", async () => {
    responder = () => new Response(null, { status: 204 });
    await deletePostComment("tok", ORG, POST, "42", VERSION, tracker);
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toContain(`/comments/42?actor=${encodeURIComponent(ORG)}`);
  });

  it("reacts and removes a reaction as the Page", async () => {
    responder = () => new Response(null, { status: 201 });
    await createReactionOnTarget("tok", ORG, POST, "PRAISE", VERSION, tracker);
    await deleteReactionOnTarget("tok", ORG, POST, VERSION, tracker);

    expect(calls[0].url).toBe(
      `https://api.linkedin.com/rest/reactions?actor=${encodeURIComponent(ORG)}`
    );
    expect(calls[0].body).toEqual({ root: POST, reactionType: "PRAISE" });
    expect(calls[1].method).toBe("DELETE");
    expect(calls[1].url).toBe(
      `https://api.linkedin.com/rest/reactions/(actor:${encodeURIComponent(ORG)},entity:${encodeURIComponent(POST)})`
    );
  });
});

describe("Matched Audiences", () => {
  it("creates a contact segment on the sponsored account and reads the ID from x-restli-id", async () => {
    responder = () => new Response(null, { status: 201, headers: { "x-restli-id": "555" } });
    const res = await createAudience("tok", "508000000", "Q1 leads", VERSION);
    expect(res.segmentId).toBe("555");
    expect(calls[0].url).toBe("https://api.linkedin.com/rest/dmpSegments");
    expectRestHeaders(calls[0]);
    expect(calls[0].body).toEqual({
      account: "urn:li:sponsoredAccount:508000000",
      name: "Q1 leads",
      sourcePlatform: "DIRECT_API",
      destinations: [{ destination: "LINKEDIN" }],
    });
  });

  it("creates a COMPANY segment for ABM lists", async () => {
    responder = () => new Response(null, { status: 201, headers: { "x-restli-id": "556" } });
    await createAudience("tok", "508000000", "ABM targets", VERSION, { segmentType: "COMPANY" });
    expect(calls[0].body).toMatchObject({ type: "COMPANY", sourcePlatform: "DIRECT_API" });
  });

  it("uploads companies with BATCH_CREATE using LinkedIn's company field names", async () => {
    responder = () =>
      json({ statuses: { "0": { status: 201 }, "1": { status: 201 } } });
    const res = await addCompaniesToAudience(
      "tok",
      "556",
      [
        { companyName: "Pentalcloud", companyWebsiteDomain: "pentalcloud.com" },
        { organizationUrn: "urn:li:organization:1586" },
      ],
      VERSION,
      { sleep: async () => {} }
    );
    expect(res).toMatchObject({ totalSucceeded: 2, totalFailed: 0 });
    expect(calls[0].url).toBe("https://api.linkedin.com/rest/dmpSegments/556/companies");
    expect(calls[0].headers.get("x-restli-method")).toBe("BATCH_CREATE");
    expect(calls[0].body).toEqual({
      elements: [
        { action: "ADD", companyName: "Pentalcloud", companyWebsiteDomain: "pentalcloud.com" },
        { action: "ADD", organizationUrn: "urn:li:organization:1586" },
      ],
    });
  });

  it("wraps no-ID responses as an error instead of silently succeeding", async () => {
    responder = () => new Response(null, { status: 201 });
    await expect(createAudience("tok", "508000000", "x", VERSION)).rejects.toThrow(
      /did not return a segment ID/
    );
  });
});

describe("Day-45 token refresh selection (MongoDB store)", () => {
  it("only picks never-refreshed connections once they are 45+ days old", async () => {
    const now = new Date("2026-12-16T00:00:00.000Z");
    await mongoLinkedInStore.findConnectionsEligibleForRefresh("ads", 45, now, 10);
    const cutoff = new Date(now.getTime() - 45 * 86400_000);

    const ageClause = (capturedRefreshFilter?.$and as Array<{ $or: unknown[] }>)[0].$or;
    expect(ageClause).toEqual([
      { lastRefreshedAt: null, createdAt: { $lte: cutoff } },
      { lastRefreshedAt: { $lte: cutoff } },
    ]);
  });
});

describe("Comment author labels", () => {
  it("names the Page's own and other Pages' comments, and labels people as LinkedIn member", async () => {
    const { resolveCommentAuthors } = await import("@/Backend/lib/linkedin/community");
    responder = (url) => {
      if (url.includes("/rest/organizationsLookup")) {
        return json({ results: { "1586": { localizedName: "LinkedIn" } } });
      }
      return new Response("unexpected", { status: 500 });
    };
    const base = { createdAt: null, text: "hi", likeCount: null };
    const out = await resolveCommentAuthors(
      "tok",
      [
        { ...base, commentUrn: "c1", authorUrn: ORG },
        { ...base, commentUrn: "c2", authorUrn: "urn:li:organization:1586" },
        { ...base, commentUrn: "c3", authorUrn: "urn:li:person:abc" },
        { ...base, commentUrn: "c4", authorUrn: "urn:li:organization:1586" },
      ],
      ORG,
      [{ organizationId: "12345", name: "Pentalcloud" }],
      VERSION,
      tracker
    );

    // Only one batched lookup, and only for the Page we don't already know.
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.linkedin.com/rest/organizationsLookup?ids=List(1586)");
    expectRestHeaders(calls[0]);
    expect(out.map((c) => [c.authorName, c.authorType, c.isOwnPage])).toEqual([
      ["Pentalcloud", "organization", true],
      ["LinkedIn", "organization", false],
      ["LinkedIn member", "person", false],
      ["LinkedIn", "organization", false],
    ]);
  });

  it("falls back to generic labels when the lookup fails or the usage guard is closed", async () => {
    const { resolveCommentAuthors } = await import("@/Backend/lib/linkedin/community");
    responder = () => new Response("forbidden", { status: 403 });
    const base = { createdAt: null, text: "hi", likeCount: null, commentUrn: "c" };
    const failed = await resolveCommentAuthors(
      "tok",
      [{ ...base, authorUrn: "urn:li:organization:777" }],
      ORG,
      [],
      VERSION,
      tracker
    );
    expect(failed[0].authorName).toBe("Company Page");

    calls = [];
    const closed = await resolveCommentAuthors(
      "tok",
      [{ ...base, authorUrn: "urn:li:organization:777" }],
      ORG,
      [],
      VERSION,
      { canMakeNonEssentialCall: () => false, recordCall: () => undefined }
    );
    expect(calls).toHaveLength(0);
    expect(closed[0].authorName).toBe("Company Page");
  });
});
