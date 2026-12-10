import { getMetaGraphVersion } from "@/Backend/Config/env";
import {
  getCollections,
  MediaAssetDoc,
  SocialConnectionDoc,
} from "@/Backend/DB/models";
import {
  buildSignedMetaMediaUrl,
  MAX_INSTAGRAM_IMAGE_BYTES,
  readMediaFileBuffer,
} from "@/Backend/Media/storage";
import { MetaHost, metaGraphFetch } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";

export interface InstagramPublishResult {
  metaPostId: string;
  metaContainerId: string;
  postUrl: string | null;
}

interface IgCreateContainerResponse {
  id?: string;
  uri?: string;
}

interface IgContainerStatusResponse {
  id?: string;
  status_code?: "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";
  status?: string;
}

interface IgMediaPublishResponse {
  id?: string;
}

interface IgMediaPermalinkResponse {
  id?: string;
  permalink?: string;
}

export function validateInstagramPostInput(
  content: string,
  assets: MediaAssetDoc[]
): void {
  if (assets.length === 0) {
    throw new Error(
      "Instagram does not support text-only posts. Upload at least one image or video."
    );
  }
  if (assets.length > 10) {
    throw new Error("Instagram carousels support a maximum of 10 media items.");
  }
  if (content.length > 2200) {
    throw new Error("Instagram captions cannot exceed 2,200 characters.");
  }
  for (const asset of assets) {
    if (
      asset.mediaType === "image" &&
      asset.sizeBytes > MAX_INSTAGRAM_IMAGE_BYTES
    ) {
      throw new Error(
        `Image "${asset.originalName}" exceeds Instagram's 8 MB limit.`
      );
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForContainerReady(params: {
  containerId: string;
  host: MetaHost;
  accessToken: string;
  maxAttempts?: number;
  intervalMs?: number;
}): Promise<void> {
  const maxAttempts = params.maxAttempts ?? 24;
  const intervalMs = params.intervalMs ?? 2500;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const status = await metaGraphFetch<IgContainerStatusResponse>(
      `/${params.containerId}`,
      {
        host: params.host,
        method: "GET",
        query: { fields: "status_code,status" },
        accessToken: params.accessToken,
      }
    );

    if (
      status.status_code === "FINISHED" ||
      status.status_code === "PUBLISHED"
    ) {
      return;
    }

    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new Error(
        `Instagram media container processing failed (${status.status_code}): ${
          status.status || "Unsupported media dimensions, encoding, or unreachable media URL."
        }`
      );
    }

    await sleep(intervalMs);
  }

  throw new Error(
    "Timed out waiting for Instagram media container processing to finish."
  );
}

async function resolveInstagramPermalink(
  mediaId: string,
  host: MetaHost,
  accessToken: string
): Promise<string | null> {
  try {
    const res = await metaGraphFetch<IgMediaPermalinkResponse>(`/${mediaId}`, {
      host,
      method: "GET",
      query: { fields: "id,permalink" },
      accessToken,
    });
    return res.permalink || null;
  } catch {
    return null;
  }
}

async function findStagingFacebookPage(
  connection: SocialConnectionDoc
): Promise<{ pageId: string; pageToken: string } | null> {
  try {
    const { socialConnections } = await getCollections();
    const pageConn = connection.linkedPageId
      ? (await socialConnections.findOne({
          workspaceId: connection.workspaceId,
          platform: "facebook",
          externalAccountId: connection.linkedPageId,
          status: "connected",
        })) ||
        (await socialConnections.findOne({
          workspaceId: connection.workspaceId,
          platform: "facebook",
          status: "connected",
        }))
      : await socialConnections.findOne({
          workspaceId: connection.workspaceId,
          platform: "facebook",
          status: "connected",
        });

    if (!pageConn) return null;

    const storedToken = decryptSecret(pageConn.encryptedAccessToken);
    const candidates = [storedToken];
    if (pageConn.encryptedUserToken) {
      const userTok = decryptSecret(pageConn.encryptedUserToken);
      if (userTok && userTok !== storedToken) candidates.push(userTok);
    }

    for (const tok of candidates) {
      try {
        const res = await metaGraphFetch<{ access_token?: string }>(
          `/${pageConn.externalAccountId}`,
          {
            host: "facebook",
            method: "GET",
            query: { fields: "access_token" },
            accessToken: tok,
          }
        );
        if (res.access_token) {
          return {
            pageId: pageConn.externalAccountId,
            pageToken: res.access_token,
          };
        }
      } catch {
        // Fallback to stored token
      }
    }

    return {
      pageId: pageConn.externalAccountId,
      pageToken: storedToken,
    };
  } catch {
    return null;
  }
}

async function stageImageViaFacebookPage(params: {
  pageId: string;
  pageToken: string;
  asset: MediaAssetDoc;
}): Promise<{ photoId: string; cdnUrl: string }> {
  const buffer = await readMediaFileBuffer(params.asset.storageKey);
  const form = new FormData();
  form.append(
    "source",
    new Blob([new Uint8Array(buffer)], { type: params.asset.mimeType }),
    params.asset.originalName
  );
  form.append("published", "false");
  form.append("temporary", "true");

  const uploaded = await metaGraphFetch<{ id?: string }>(
    `/${params.pageId}/photos`,
    {
      host: "facebook",
      method: "POST",
      body: form,
      accessToken: params.pageToken,
    }
  );
  if (!uploaded.id) {
    throw new Error("Failed to stage image on Meta CDN.");
  }

  const info = await metaGraphFetch<{
    images?: Array<{ source?: string }>;
  }>(`/${uploaded.id}`, {
    host: "facebook",
    method: "GET",
    query: { fields: "images" },
    accessToken: params.pageToken,
  });

  const cdnUrl = info.images?.[0]?.source;
  if (!cdnUrl) {
    throw new Error("Meta did not return an HTTPS image URL for staged media.");
  }

  return { photoId: uploaded.id, cdnUrl };
}

async function createVideoContainerWithResumableUpload(params: {
  igId: string;
  host: MetaHost;
  accessToken: string;
  asset: MediaAssetDoc;
  caption?: string;
  isCarouselItem: boolean;
}): Promise<string> {
  const buffer = await readMediaFileBuffer(params.asset.storageKey);
  const initBody = new URLSearchParams({
    upload_type: "resumable",
    media_type: params.isCarouselItem ? "VIDEO" : "REELS",
  });
  if (params.isCarouselItem) {
    initBody.set("is_carousel_item", "true");
  } else if (params.caption) {
    initBody.set("caption", params.caption);
  }

  const container = await metaGraphFetch<IgCreateContainerResponse>(
    `/${params.igId}/media`,
    {
      host: params.host,
      method: "POST",
      body: initBody,
      accessToken: params.accessToken,
    }
  );

  if (!container.id) {
    throw new Error("Instagram did not return a resumable video container ID.");
  }

  const uploadUri =
    container.uri ||
    `https://rupload.facebook.com/ig-api-upload/${getMetaGraphVersion()}/${container.id}`;

  const uploadRes = await fetch(uploadUri, {
    method: "POST",
    headers: {
      Authorization: `OAuth ${params.accessToken}`,
      offset: "0",
      file_size: String(buffer.byteLength),
    },
    body: new Uint8Array(buffer),
    cache: "no-store",
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new Error(
      `Instagram resumable video upload failed (${uploadRes.status}): ${errText || "Upload error"}`
    );
  }

  await waitForContainerReady({
    containerId: container.id,
    host: params.host,
    accessToken: params.accessToken,
    maxAttempts: 30,
    intervalMs: 3000,
  });

  return container.id;
}

export async function publishToInstagramAccount(params: {
  connection: SocialConnectionDoc;
  content: string;
  mediaAssets: MediaAssetDoc[];
  requestOrigin?: string;
}): Promise<InstagramPublishResult> {
  const { connection, content, mediaAssets, requestOrigin } = params;
  validateInstagramPostInput(content, mediaAssets);

  const igId = connection.externalAccountId;
  const accessToken = decryptSecret(connection.encryptedAccessToken);
  const host: MetaHost =
    connection.authMethod === "instagram_login" ? "instagram" : "facebook";
  const caption = content.trim();

  const stagedPhotos: Array<{ photoId: string; pageToken: string }> = [];

  try {
    // Resolve Meta-accessible URLs (or local Meta binary staging / resumable video upload on localhost)
    let stagingPage: { pageId: string; pageToken: string } | null | undefined;
    const preparedItems: Array<{
      asset: MediaAssetDoc;
      publicUrl?: string;
      useResumableVideo?: boolean;
    }> = [];

    for (const asset of mediaAssets) {
      const signed = buildSignedMetaMediaUrl(
        asset._id!.toHexString(),
        requestOrigin
      );

      if (signed.isPublicHttps) {
        preparedItems.push({ asset, publicUrl: signed.url });
        continue;
      }

      if (asset.mediaType === "video" && host === "facebook") {
        preparedItems.push({ asset, useResumableVideo: true });
        continue;
      }

      if (asset.mediaType === "image") {
        if (stagingPage === undefined) {
          stagingPage = await findStagingFacebookPage(connection);
        }
        if (stagingPage) {
          const staged = await stageImageViaFacebookPage({
            pageId: stagingPage.pageId,
            pageToken: stagingPage.pageToken,
            asset,
          });
          stagedPhotos.push({
            photoId: staged.photoId,
            pageToken: stagingPage.pageToken,
          });
          preparedItems.push({ asset, publicUrl: staged.cdnUrl });
          continue;
        }
      }

      throw new Error(
        "Instagram Graph API requires a publicly reachable HTTPS APP_PUBLIC_URL (or a connected Facebook Page in this workspace for automatic image staging) so Meta's servers can download uploaded media."
      );
    }

    let publishContainerId: string;

    // 1. Single Image or Video/Reel
    if (preparedItems.length === 1) {
      const item = preparedItems[0];

      if (item.useResumableVideo) {
        publishContainerId = await createVideoContainerWithResumableUpload({
          igId,
          host,
          accessToken,
          asset: item.asset,
          caption: caption || undefined,
          isCarouselItem: false,
        });
      } else {
        const body = new URLSearchParams();
        if (caption) body.set("caption", caption);

        if (item.asset.mediaType === "video") {
          body.set("media_type", "REELS");
          body.set("video_url", item.publicUrl!);
        } else {
          body.set("image_url", item.publicUrl!);
        }

        const container = await metaGraphFetch<IgCreateContainerResponse>(
          `/${igId}/media`,
          {
            host,
            method: "POST",
            body,
            accessToken,
          }
        );

        if (!container.id) {
          throw new Error("Instagram did not return a media container ID.");
        }

        await waitForContainerReady({
          containerId: container.id,
          host,
          accessToken,
          maxAttempts: item.asset.mediaType === "video" ? 30 : 12,
          intervalMs: item.asset.mediaType === "video" ? 3000 : 1500,
        });

        publishContainerId = container.id;
      }
    } else {
      // 2. Carousel (2-10 items)
      const childIds: string[] = [];
      for (const item of preparedItems) {
        if (item.useResumableVideo) {
          const childId = await createVideoContainerWithResumableUpload({
            igId,
            host,
            accessToken,
            asset: item.asset,
            isCarouselItem: true,
          });
          childIds.push(childId);
          continue;
        }

        const childBody = new URLSearchParams({
          is_carousel_item: "true",
        });
        if (item.asset.mediaType === "video") {
          childBody.set("media_type", "VIDEO");
          childBody.set("video_url", item.publicUrl!);
        } else {
          childBody.set("image_url", item.publicUrl!);
        }

        const childRes = await metaGraphFetch<IgCreateContainerResponse>(
          `/${igId}/media`,
          {
            host,
            method: "POST",
            body: childBody,
            accessToken,
          }
        );

        if (!childRes.id) {
          throw new Error(
            `Failed to create Instagram carousel child container for "${item.asset.originalName}".`
          );
        }

        await waitForContainerReady({
          containerId: childRes.id,
          host,
          accessToken,
          maxAttempts: item.asset.mediaType === "video" ? 30 : 12,
          intervalMs: item.asset.mediaType === "video" ? 3000 : 1500,
        });

        childIds.push(childRes.id);
      }

      const parentBody = new URLSearchParams({
        media_type: "CAROUSEL",
        children: childIds.join(","),
      });
      if (caption) {
        parentBody.set("caption", caption);
      }

      const parentRes = await metaGraphFetch<IgCreateContainerResponse>(
        `/${igId}/media`,
        {
          host,
          method: "POST",
          body: parentBody,
          accessToken,
        }
      );

      if (!parentRes.id) {
        throw new Error(
          "Instagram did not return a carousel parent container ID."
        );
      }

      await waitForContainerReady({
        containerId: parentRes.id,
        host,
        accessToken,
        maxAttempts: 12,
        intervalMs: 1500,
      });

      publishContainerId = parentRes.id;
    }

    // 3. Publish verified container
    const publishBody = new URLSearchParams({
      creation_id: publishContainerId,
    });

    const published = await metaGraphFetch<IgMediaPublishResponse>(
      `/${igId}/media_publish`,
      {
        host,
        method: "POST",
        body: publishBody,
        accessToken,
      }
    );

    if (!published.id) {
      throw new Error(
        "Instagram media_publish did not return a published media ID."
      );
    }

    const postUrl = await resolveInstagramPermalink(
      published.id,
      host,
      accessToken
    );

    return {
      metaPostId: published.id,
      metaContainerId: publishContainerId,
      postUrl,
    };
  } finally {
    for (const staged of stagedPhotos) {
      try {
        await metaGraphFetch(`/${staged.photoId}`, {
          host: "facebook",
          method: "DELETE",
          accessToken: staged.pageToken,
        });
      } catch {
        // Temporary staging photos also auto-expire on Meta
      }
    }
  }
}

