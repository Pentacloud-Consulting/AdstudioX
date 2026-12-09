import { MediaAssetDoc, SocialConnectionDoc } from "@/Backend/DB/models";
import { readMediaFileBuffer } from "@/Backend/Media/storage";
import { metaGraphFetch } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";

export interface FacebookPublishResult {
  metaPostId: string;
  postUrl: string | null;
}

interface FacebookFeedResponse {
  id?: string;
}

interface FacebookPhotoResponse {
  id?: string;
  post_id?: string;
}

interface FacebookVideoResponse {
  id?: string;
}

interface FacebookPermalinkResponse {
  id?: string;
  permalink_url?: string;
}

export function validateFacebookPostInput(
  content: string,
  assets: MediaAssetDoc[]
): void {
  const trimmed = content.trim();
  if (!trimmed && assets.length === 0) {
    throw new Error(
      "Facebook posts require either post text or at least one image/video."
    );
  }
  const videos = assets.filter((a) => a.mediaType === "video");
  const images = assets.filter((a) => a.mediaType === "image");

  if (videos.length > 1) {
    throw new Error("Facebook supports uploading one video per post.");
  }
  if (videos.length === 1 && images.length > 0) {
    throw new Error(
      "Cannot mix videos and images in a single Facebook post. Publish them separately."
    );
  }
  if (images.length > 10) {
    throw new Error("Facebook multi-image posts support up to 10 images.");
  }
}

async function resolveFacebookPermalink(
  postId: string,
  pageToken: string
): Promise<string> {
  try {
    const info = await metaGraphFetch<FacebookPermalinkResponse>(`/${postId}`, {
      host: "facebook",
      method: "GET",
      query: { fields: "permalink_url" },
      accessToken: pageToken,
    });
    if (info.permalink_url) return info.permalink_url;
  } catch {
    // Non-fatal fallback
  }
  return `https://www.facebook.com/${postId}`;
}

export async function publishToFacebookPage(params: {
  connection: SocialConnectionDoc;
  content: string;
  mediaAssets: MediaAssetDoc[];
}): Promise<FacebookPublishResult> {
  const { connection, content, mediaAssets } = params;
  validateFacebookPostInput(content, mediaAssets);

  const pageId = connection.externalAccountId;
  const pageToken = decryptSecret(connection.encryptedAccessToken);
  const message = content.trim();

  // 1. Text-only post
  if (mediaAssets.length === 0) {
    const body = new URLSearchParams({ message });
    const res = await metaGraphFetch<FacebookFeedResponse>(`/${pageId}/feed`, {
      host: "facebook",
      method: "POST",
      body,
      accessToken: pageToken,
    });
    if (!res.id) {
      throw new Error("Meta did not return a Facebook post ID.");
    }
    const postUrl = await resolveFacebookPermalink(res.id, pageToken);
    return { metaPostId: res.id, postUrl };
  }

  // 2. Video post
  if (mediaAssets.length === 1 && mediaAssets[0].mediaType === "video") {
    const video = mediaAssets[0];
    const buffer = await readMediaFileBuffer(video.storageKey);
    const form = new FormData();
    form.append(
      "source",
      new Blob([new Uint8Array(buffer)], { type: video.mimeType }),
      video.originalName
    );
    if (message) {
      form.append("description", message);
    }

    const res = await metaGraphFetch<FacebookVideoResponse>(
      `/${pageId}/videos`,
      {
        host: "facebook_video",
        method: "POST",
        body: form,
        accessToken: pageToken,
        timeoutMs: 120000,
      }
    );

    if (!res.id) {
      throw new Error("Meta did not return a Facebook video ID.");
    }
    return {
      metaPostId: res.id,
      postUrl: `https://www.facebook.com/${pageId}/videos/${res.id}`,
    };
  }

  // 3. Single-image post
  if (mediaAssets.length === 1) {
    const image = mediaAssets[0];
    const buffer = await readMediaFileBuffer(image.storageKey);
    const form = new FormData();
    form.append(
      "source",
      new Blob([new Uint8Array(buffer)], { type: image.mimeType }),
      image.originalName
    );
    form.append("published", "true");
    if (message) {
      form.append("caption", message);
    }

    const res = await metaGraphFetch<FacebookPhotoResponse>(
      `/${pageId}/photos`,
      {
        host: "facebook",
        method: "POST",
        body: form,
        accessToken: pageToken,
        timeoutMs: 60000,
      }
    );

    const postId = res.post_id || res.id;
    if (!postId) {
      throw new Error("Meta did not return a Facebook photo post ID.");
    }
    const postUrl = await resolveFacebookPermalink(postId, pageToken);
    return { metaPostId: postId, postUrl };
  }

  // 4. Multiple-image post (upload unpublished photos -> attach to /feed)
  const mediaFbIds: string[] = [];
  for (const image of mediaAssets) {
    const buffer = await readMediaFileBuffer(image.storageKey);
    const form = new FormData();
    form.append(
      "source",
      new Blob([new Uint8Array(buffer)], { type: image.mimeType }),
      image.originalName
    );
    form.append("published", "false");

    const uploadRes = await metaGraphFetch<FacebookPhotoResponse>(
      `/${pageId}/photos`,
      {
        host: "facebook",
        method: "POST",
        body: form,
        accessToken: pageToken,
        timeoutMs: 60000,
      }
    );

    if (!uploadRes.id) {
      throw new Error(
        `Failed to upload image "${image.originalName}" for multi-photo Facebook post.`
      );
    }
    mediaFbIds.push(uploadRes.id);
  }

  const feedBody = new URLSearchParams();
  if (message) {
    feedBody.set("message", message);
  }
  feedBody.set(
    "attached_media",
    JSON.stringify(mediaFbIds.map((id) => ({ media_fbid: id })))
  );

  const feedRes = await metaGraphFetch<FacebookFeedResponse>(
    `/${pageId}/feed`,
    {
      host: "facebook",
      method: "POST",
      body: feedBody,
      accessToken: pageToken,
    }
  );

  if (!feedRes.id) {
    throw new Error("Meta did not return a Facebook multi-photo post ID.");
  }

  const postUrl = await resolveFacebookPermalink(feedRes.id, pageToken);
  return { metaPostId: feedRes.id, postUrl };
}

