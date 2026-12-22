import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/Backend/Security/crypto";

const wsA = new ObjectId();
const wsB = new ObjectId();
const igConnA = new ObjectId();
const fbConnA = new ObjectId();
const fbConnB = new ObjectId();

const socialConnStore: Array<Record<string, unknown>> = [];

function matchQuery(
  doc: Record<string, unknown>,
  query: Record<string, unknown>
): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v instanceof ObjectId) {
      return doc[k] instanceof ObjectId && (doc[k] as ObjectId).equals(v);
    }
    if (v && typeof v === "object" && "$ne" in (v as Record<string, unknown>)) {
      return doc[k] !== (v as { $ne: unknown }).$ne;
    }
    return doc[k] === v;
  });
}

vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    socialConnections: {
      findOne: async (query: Record<string, unknown>) =>
        socialConnStore.find((d) => matchQuery(d, query)) || null,
      updateOne: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown> }
      ) => {
        const idx = socialConnStore.findIndex((d) => matchQuery(d, filter));
        if (idx >= 0) {
          Object.assign(socialConnStore[idx], update.$set || {});
        }
      },
    },
  }),
}));

import {
  deleteFacebookPagePost,
  deleteInstagramMedia,
  fetchFacebookPageAnalytics,
  fetchInstagramAccountAnalytics,
  updateFacebookPagePost,
} from "@/Backend/Meta/analytics";

describe("Meta Graph v27.0 Facebook & Instagram Analytics", () => {
  beforeEach(() => {
    socialConnStore.length = 0;
    socialConnStore.push(
      {
        _id: igConnA,
        workspaceId: wsA,
        platform: "instagram",
        authMethod: "facebook_login",
        externalAccountId: "ig_acct_1",
        accountName: "Ad Studio X",
        username: "adstudioxofficial",
        encryptedAccessToken: encryptSecret("ig_tok_A"),
        status: "connected",
      },
      {
        _id: fbConnA,
        workspaceId: wsA,
        platform: "facebook",
        authMethod: "facebook_login",
        externalAccountId: "fb_page_1",
        accountName: "Pentacloud LLC",
        encryptedAccessToken: encryptSecret("fb_tok_A"),
        encryptedUserToken: encryptSecret("usr_tok_A"),
        status: "connected",
      },
      {
        _id: fbConnB,
        workspaceId: wsB,
        platform: "facebook",
        authMethod: "facebook_login",
        externalAccountId: "fb_page_B",
        accountName: "Other Workspace Page",
        encryptedAccessToken: encryptSecret("fb_tok_B"),
        status: "connected",
      }
    );
    vi.restoreAllMocks();
  });

  it("fetches Instagram overview metrics, paginated Reels/posts, and calculates engagement rate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("/ig_acct_1/media")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "ig_reel_1",
                  caption: "Behind the scenes Reel",
                  media_type: "VIDEO",
                  media_product_type: "REELS",
                  media_url: "https://cdn.example.com/reel.mp4",
                  thumbnail_url: "https://cdn.example.com/thumb.jpg",
                  permalink: "https://instagram.com/reel/abc",
                  timestamp: "2026-12-01T10:00:00Z",
                  like_count: 150,
                  comments_count: 20,
                },
              ],
              paging: {
                cursors: { after: "cursor_next_ig" },
                next: "https://graph.facebook.com/next",
              },
            }),
            { status: 200 }
          );
        }
        if (u.includes("/ig_reel_1/insights")) {
          return new Response(
            JSON.stringify({
              data: [
                { name: "views", values: [{ value: 2400 }] },
                { name: "reach", values: [{ value: 1800 }] },
                { name: "likes", values: [{ value: 150 }] },
                { name: "comments", values: [{ value: 20 }] },
                { name: "shares", values: [{ value: 15 }] },
                { name: "saved", values: [{ value: 35 }] },
                { name: "total_interactions", values: [{ value: 220 }] },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/ig_acct_1")) {
          return new Response(
            JSON.stringify({
              id: "ig_acct_1",
              username: "adstudioxofficial",
              name: "Ad Studio X",
              media_count: 42,
              followers_count: 12500,
              follows_count: 180,
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const res = await fetchInstagramAccountAnalytics({
      workspaceId: wsA.toHexString(),
      connectionId: igConnA.toHexString(),
    });

    if ("post" in res) throw new Error("Expected dashboard payload");
    expect(res.overview.totalPosts).toBe(42);
    expect(res.overview.totalFollowers).toBe(12500);
    expect(res.overview.totalFollowing).toBe(180);
    expect(res.posts).toHaveLength(1);
    expect(res.posts[0].formatLabel).toBe("Reel");
    expect(res.posts[0].metrics).toMatchObject({
      views: 2400,
      reach: 1800,
      likes: 150,
      comments: 20,
      shares: 15,
      saves: 35,
      totalInteractions: 220,
      engagementRate: 12.22,
    });
    expect(res.paging.nextCursor).toBe("cursor_next_ig");
  });

  it("handles Facebook Page overview, post insights, and blocks cross-workspace access", async () => {
    await expect(
      fetchFacebookPageAnalytics({
        workspaceId: wsA.toHexString(),
        connectionId: fbConnB.toHexString(),
      })
    ).rejects.toThrow(/not found for this workspace/i);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("/fb_page_1?fields=access_token")) {
          return new Response(
            JSON.stringify({ access_token: "fresh_page_tok" }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_page_1/published_posts") && u.includes("summary=true")) {
          return new Response(
            JSON.stringify({ data: [], summary: { total_count: 18 } }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_page_1/published_posts")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "fb_page_1_post_1",
                  message: "Product Launch",
                  created_time: "2026-12-05T12:00:00Z",
                  permalink_url: "https://facebook.com/fb_page_1/posts/1",
                  full_picture: "https://cdn.example.com/fb.jpg",
                  status_type: "added_photos",
                  shares: { count: 8 },
                  reactions: { summary: { total_count: 90 } },
                  comments: { summary: { total_count: 12 } },
                },
              ],
              paging: {},
            }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_page_1_post_1/insights")) {
          return new Response(
            JSON.stringify({
              data: [
                { name: "post_media_view", values: [{ value: 1200 }] },
                { name: "post_impressions_unique", values: [{ value: 1000 }] },
                { name: "post_impressions", values: [{ value: 1350 }] },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_page_1")) {
          return new Response(
            JSON.stringify({
              id: "fb_page_1",
              name: "Pentacloud LLC",
              followers_count: 5400,
              fan_count: 5200,
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const res = await fetchFacebookPageAnalytics({
      workspaceId: wsA.toHexString(),
      connectionId: fbConnA.toHexString(),
    });

    if ("post" in res) throw new Error("Expected dashboard payload");
    expect(res.overview.totalFollowers).toBe(5400);
    expect(res.overview.totalLikes).toBe(5200);
    expect(res.overview.totalPublishedPosts).toBe(18);
    expect(res.posts).toHaveLength(1);
    expect(res.posts[0].metrics).toMatchObject({
      views: 1200,
      reach: 1000,
      impressions: 1350,
      likesAndReactions: 90,
      comments: 12,
      shares: 8,
      totalEngagement: 110,
      engagementRate: 11,
    });
  });

  it("updates Facebook Page captions, deletes FB & IG posts via Graph API v27.0, and enforces tenant isolation", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.includes("/fb_page_1?fields=access_token")) {
        return new Response(
          JSON.stringify({ access_token: "fresh_page_tok" }),
          { status: 200 }
        );
      }
      if (u.includes("/fb_page_1_post_1") && init?.method === "POST") {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (
        (u.includes("/fb_page_1_post_1") || u.includes("/ig_reel_1")) &&
        init?.method === "DELETE"
      ) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const updated = await updateFacebookPagePost({
      workspaceId: wsA.toHexString(),
      connectionId: fbConnA.toHexString(),
      postId: "fb_page_1_post_1",
      message: "Updated FB caption",
    });
    expect(updated.message).toBe("Updated FB caption");

    const delFb = await deleteFacebookPagePost({
      workspaceId: wsA.toHexString(),
      connectionId: fbConnA.toHexString(),
      postId: "fb_page_1_post_1",
    });
    expect(delFb.deletedId).toBe("fb_page_1_post_1");

    const delIg = await deleteInstagramMedia({
      workspaceId: wsA.toHexString(),
      connectionId: igConnA.toHexString(),
      mediaId: "ig_reel_1",
    });
    expect(delIg.deletedId).toBe("ig_reel_1");

    await expect(
      updateFacebookPagePost({
        workspaceId: wsA.toHexString(),
        connectionId: fbConnB.toHexString(),
        postId: "fb_page_b_post_1",
        message: "Unauthorized edit",
      })
    ).rejects.toThrow(/not found for this workspace/i);
  });

  it("falls back smoothly on published_posts without comments field when Meta returns #10 pages_read_user_content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("fields=access_token")) {
          return new Response(
            JSON.stringify({ access_token: "fresh_page_tok" }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_page_1/published_posts")) {
          if (u.includes("summary=true")) {
            return new Response(
              JSON.stringify({ data: [], summary: { total_count: 1 } }),
              { status: 200 }
            );
          }
          if (u.includes("comments.summary")) {
            return new Response(
              JSON.stringify({
                error: {
                  message:
                    "(#10) This endpoint requires the 'pages_read_user_content' permission",
                  code: 10,
                },
              }),
              { status: 400 }
            );
          }
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "fb_post_fallback_1",
                  message: "Product Launch on FB Page",
                  created_time: "2026-12-09T10:00:00Z",
                  permalink_url: "https://facebook.com/fb_post_fallback_1",
                  full_picture: "https://cdn.example.com/fb.jpg",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/fb_post_fallback_1/insights")) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        if (u.includes("/fb_page_1")) {
          return new Response(
            JSON.stringify({
              id: "fb_page_1",
              name: "Pentacloud LLC",
              followers_count: 10,
              fan_count: 5,
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const fb = await fetchFacebookPageAnalytics({
      workspaceId: wsA.toHexString(),
      connectionId: fbConnA.toHexString(),
    });

    expect("overview" in fb).toBe(true);
    if ("overview" in fb) {
      expect(fb.overview.totalPublishedPosts).toBe(1);
      expect(fb.posts).toHaveLength(1);
      expect(fb.posts[0].id).toBe("fb_post_fallback_1");
      expect(fb.posts[0].message).toBe("Product Launch on FB Page");
    }
  });
});

