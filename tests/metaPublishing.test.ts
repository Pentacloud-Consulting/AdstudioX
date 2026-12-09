import fs from "fs/promises";
import os from "os";
import path from "path";
import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/Backend/Security/crypto";
import { MediaAssetDoc, SocialConnectionDoc } from "@/Backend/DB/models";
import {
  publishToFacebookPage,
  validateFacebookPostInput,
} from "@/Backend/Meta/facebookPublisher";
import {
  publishToInstagramAccount,
  validateInstagramPostInput,
} from "@/Backend/Meta/instagramPublisher";

function makeAsset(overrides: Partial<MediaAssetDoc>): MediaAssetDoc {
  return {
    _id: new ObjectId(),
    workspaceId: new ObjectId(),
    uploadedByUserId: new ObjectId(),
    storageKey: "sample.jpg",
    originalName: "sample.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 1024 * 200,
    mediaType: "image",
    createdAt: new Date(),
    ...overrides,
  };
}

function makeConnection(
  overrides: Partial<SocialConnectionDoc>
): SocialConnectionDoc {
  return {
    _id: new ObjectId(),
    workspaceId: new ObjectId(),
    connectedByUserId: new ObjectId(),
    platform: "facebook",
    authMethod: "facebook_login",
    externalAccountId: "100200300",
    accountName: "Test Page",
    encryptedUserToken: encryptSecret("user_tok"),
    encryptedAccessToken: encryptSecret("page_or_ig_tok"),
    grantedScopes: ["pages_manage_posts"],
    status: "connected",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("Meta Graph API v27.0 Publishing & Validation", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "adstudiox-media-"));
    process.env.MEDIA_STORAGE_DIR = tmpDir;
    process.env.APP_PUBLIC_URL = "https://adstudiox.example.com";
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    delete process.env.MEDIA_STORAGE_DIR;
    delete process.env.APP_PUBLIC_URL;
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("validates Facebook input rules", () => {
    expect(() => validateFacebookPostInput("   ", [])).toThrow();
    expect(() => validateFacebookPostInput("Hello FB", [])).not.toThrow();
    expect(() =>
      validateFacebookPostInput("Mix", [
        makeAsset({ mediaType: "image" }),
        makeAsset({ mediaType: "video", mimeType: "video/mp4" }),
      ])
    ).toThrow();
  });

  it("validates Instagram rules (no text-only, max 10 items, <= 8MB image)", () => {
    expect(() => validateInstagramPostInput("Text only", [])).toThrow(
      /does not support text-only/i
    );
    expect(() =>
      validateInstagramPostInput(
        "Too big",
        [makeAsset({ sizeBytes: 9 * 1024 * 1024 })]
      )
    ).toThrow(/8 MB/);

    const eleven = Array.from({ length: 11 }, () => makeAsset({}));
    expect(() => validateInstagramPostInput("Carousel", eleven)).toThrow(
      /maximum of 10/
    );
  });

  it("publishes text and multi-image Facebook Page posts via Graph API v27.0", async () => {
    await fs.writeFile(path.join(tmpDir, "img1.jpg"), Buffer.from("img1"));
    await fs.writeFile(path.join(tmpDir, "img2.jpg"), Buffer.from("img2"));

    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      calls.push(urlStr);
      if (urlStr.includes("/photos")) {
        return new Response(
          JSON.stringify({ id: `photo_${calls.length}` }),
          { status: 200 }
        );
      }
      if (urlStr.includes("/feed")) {
        return new Response(JSON.stringify({ id: "page_123_post_999" }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          id: "page_123_post_999",
          permalink_url: "https://www.facebook.com/page_123/posts/999",
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const conn = makeConnection({ externalAccountId: "page_123" });
    const result = await publishToFacebookPage({
      connection: conn,
      content: "Multi photo launch",
      mediaAssets: [
        makeAsset({ storageKey: "img1.jpg", originalName: "img1.jpg" }),
        makeAsset({ storageKey: "img2.jpg", originalName: "img2.jpg" }),
      ],
    });

    expect(result.metaPostId).toBe("page_123_post_999");
    expect(result.postUrl).toBe("https://www.facebook.com/page_123/posts/999");
    expect(calls.every((u) => u.startsWith("https://graph.facebook.com/v27.0/"))).toBe(
      true
    );
    expect(calls.filter((u) => u.includes("/photos")).length).toBe(2);
    expect(calls.some((u) => u.includes("/feed"))).toBe(true);
  });

  it("publishes Instagram carousel via container creation, status check, and media_publish on v27.0", async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      calls.push(urlStr);
      if (urlStr.endsWith("/media")) {
        return new Response(
          JSON.stringify({ id: `container_${calls.length}` }),
          { status: 200 }
        );
      }
      if (urlStr.includes("fields=status_code")) {
        return new Response(JSON.stringify({ status_code: "FINISHED" }), {
          status: 200,
        });
      }
      if (urlStr.endsWith("/media_publish")) {
        return new Response(JSON.stringify({ id: "ig_media_777" }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          id: "ig_media_777",
          permalink: "https://www.instagram.com/p/Cxyz123/",
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const conn = makeConnection({
      platform: "instagram",
      authMethod: "facebook_login",
      externalAccountId: "ig_900",
    });

    const res = await publishToInstagramAccount({
      connection: conn,
      content: "Carousel drop",
      mediaAssets: [makeAsset({}), makeAsset({})],
    });

    expect(res.metaPostId).toBe("ig_media_777");
    expect(res.postUrl).toBe("https://www.instagram.com/p/Cxyz123/");
    expect(calls.every((u) => u.startsWith("https://graph.facebook.com/v27.0/"))).toBe(
      true
    );
    expect(calls.filter((u) => u.endsWith("/media")).length).toBe(3); // 2 children + 1 carousel parent
    expect(calls.some((u) => u.endsWith("/media_publish"))).toBe(true);
  });

  it("rejects Instagram publishing when APP_PUBLIC_URL is localhost instead of public HTTPS", async () => {
    process.env.APP_PUBLIC_URL = "http://localhost:3000";
    const conn = makeConnection({
      platform: "instagram",
      externalAccountId: "ig_900",
    });

    await expect(
      publishToInstagramAccount({
        connection: conn,
        content: "Localhost test",
        mediaAssets: [makeAsset({})],
      })
    ).rejects.toThrow(/publicly reachable HTTPS APP_PUBLIC_URL/i);
  });

  it("publishes Instagram Reels directly via rupload.facebook.com on localhost without APP_PUBLIC_URL", async () => {
    process.env.APP_PUBLIC_URL = "http://localhost:3000";
    await fs.writeFile(path.join(tmpDir, "clip.mp4"), Buffer.from("fake-mp4-bytes"));

    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      calls.push(urlStr);
      if (urlStr.endsWith("/media")) {
        return new Response(
          JSON.stringify({
            id: "ig_reel_container_1",
            uri: "https://rupload.facebook.com/ig-api-upload/v27.0/ig_reel_container_1",
          }),
          { status: 200 }
        );
      }
      if (urlStr.startsWith("https://rupload.facebook.com/ig-api-upload/")) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (urlStr.includes("fields=status_code")) {
        return new Response(JSON.stringify({ status_code: "FINISHED" }), {
          status: 200,
        });
      }
      if (urlStr.endsWith("/media_publish")) {
        return new Response(JSON.stringify({ id: "ig_reel_published_9" }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          id: "ig_reel_published_9",
          permalink: "https://www.instagram.com/reel/Creel9/",
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const conn = makeConnection({
      platform: "instagram",
      authMethod: "facebook_login",
      externalAccountId: "ig_900",
    });

    const res = await publishToInstagramAccount({
      connection: conn,
      content: "Localhost Reel upload",
      mediaAssets: [
        makeAsset({
          storageKey: "clip.mp4",
          originalName: "clip.mp4",
          mimeType: "video/mp4",
          mediaType: "video",
        }),
      ],
    });

    expect(res.metaPostId).toBe("ig_reel_published_9");
    expect(
      calls.some((u) =>
        u.startsWith("https://rupload.facebook.com/ig-api-upload/")
      )
    ).toBe(true);
  });
});

