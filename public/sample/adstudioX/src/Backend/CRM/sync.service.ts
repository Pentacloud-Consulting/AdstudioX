import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { getPlatformDb, isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import { hashEmail } from "@/Backend/lib/crypto/hash";
import {
  addUsersChunkForClient,
  createAudienceForClient,
} from "@/Backend/LinkedIn/audiences";
import { metaGraphFetch } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";
import { fetchHubSpotListEmailsInMemory } from "./hubspot.service";
import { fetchZohoListEmailsInMemory } from "./zoho.service";
import { recordCrmSyncHistory } from "./crm.store";
import {
  getMappedZapierAudience,
  saveMappedZapierAudience,
} from "./zapier.store";
import {
  CrmServiceError,
  type CrmAudienceSyncResult,
  type CrmProvider,
  type CrmSyncDestination,
  type CrmSyncSource,
} from "./crm.types";

/**
 * Normalizes and SHA-256 hashes emails strictly in memory (zero retention).
 */
export function hashEmailsInMemory(rawEmails: string[]): {
  hashes: string[];
  skippedInvalid: number;
} {
  const unique = new Set<string>();
  let skippedInvalid = 0;
  for (const email of rawEmails) {
    const h = hashEmail(email);
    if (!h) {
      skippedInvalid += 1;
      continue;
    }
    unique.add(h);
  }
  return { hashes: Array.from(unique), skippedInvalid };
}

async function resolveMetaAdsToken(workspaceId: string): Promise<string | null> {
  if (!isPlatformMongoConfigured()) return null;
  const db = await getPlatformDb();
  const doc = await db
    .collection<{ workspaceId: string; encryptedToken?: string }>(
      "meta_ads_tokens"
    )
    .findOne({ workspaceId });
  if (doc?.encryptedToken) {
    return decryptSecret(doc.encryptedToken);
  }
  if (!ObjectId.isValid(workspaceId)) return null;
  const { socialConnections } = await getCollections();
  const conn = await socialConnections.findOne({
    workspaceId: new ObjectId(workspaceId),
    status: "connected",
    platform: "facebook",
  });
  return conn?.encryptedAccessToken
    ? decryptSecret(conn.encryptedAccessToken)
    : null;
}

async function syncHashesToMetaCustomAudience(params: {
  workspaceId: string;
  adAccountId: string;
  audienceName: string;
  hashes: string[];
}): Promise<{ audienceId: string; succeeded: number; failed: number }> {
  const token = await resolveMetaAdsToken(params.workspaceId);
  if (!token) {
    throw new CrmServiceError(
      400,
      "destination_not_connected",
      "Meta Ad Account token is not connected. Connect Meta Ads under Social Integrations first."
    );
  }

  const normalizedActId = params.adAccountId.startsWith("act_")
    ? params.adAccountId
    : `act_${params.adAccountId}`;

  const created = await metaGraphFetch<{ id?: string }>(
    `/${encodeURIComponent(normalizedActId)}/customaudiences`,
    {
      host: "facebook",
      method: "POST",
      accessToken: token,
      body: {
        name: params.audienceName,
        subtype: "CUSTOM",
        customer_file_source: "USER_PROVIDED_ONLY",
        description: "Zero-retention CRM audience synced by AdStudioX",
      },
    }
  );

  const audienceId = created.id;
  if (!audienceId) {
    throw new CrmServiceError(
      502,
      "provider_rejected",
      "Meta created Custom Audience without returning an ID."
    );
  }

  const { succeeded, failed } = await uploadHashesToMetaAudience(
    token,
    audienceId,
    params.hashes
  );
  return { audienceId, succeeded, failed };
}

async function uploadHashesToMetaAudience(
  token: string,
  audienceId: string,
  hashes: string[]
): Promise<{ succeeded: number; failed: number }> {
  let succeeded = 0;
  let failed = 0;
  const chunkSize = 1000;
  for (let i = 0; i < hashes.length; i += chunkSize) {
    const chunk = hashes.slice(i, i + chunkSize);
    try {
      const upload = await metaGraphFetch<{ num_received?: number; num_invalid_entries?: number }>(
        `/${encodeURIComponent(audienceId)}/users`,
        {
          host: "facebook",
          method: "POST",
          accessToken: token,
          body: {
            payload: {
              schema: "EMAIL_SHA256",
              data: chunk,
            },
          },
        }
      );
      const invalid = Number(upload.num_invalid_entries ?? 0);
      succeeded += Math.max(0, chunk.length - invalid);
      failed += Math.min(chunk.length, invalid);
    } catch {
      failed += chunk.length;
    }
  }
  return { succeeded, failed };
}

async function pushEmailsToAdPlatform(params: {
  workspaceId: string;
  emails: string[];
  hashes: string[];
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
}): Promise<{ remoteAudienceId: string; succeededCount: number; failedCount: number }> {
  if (params.destination === "meta") {
    const res = await syncHashesToMetaCustomAudience({
      workspaceId: params.workspaceId,
      adAccountId: params.adAccountId,
      audienceName: params.audienceName,
      hashes: params.hashes,
    });
    return {
      remoteAudienceId: res.audienceId,
      succeededCount: res.succeeded,
      failedCount: res.failed,
    };
  }

  const { segmentId } = await createAudienceForClient({
    workspaceId: params.workspaceId,
    adAccountId: params.adAccountId,
    audienceName: params.audienceName,
    audienceType: "contact_list",
  });
  let succeededCount = 0;
  let failedCount = 0;
  // Note: LinkedIn addUsersChunkForClient hashes emails internally, so we pass raw emails in memory chunks
  for (let i = 0; i < params.emails.length; i += 1000) {
    const chunk = params.emails.slice(i, i + 1000);
    const res = await addUsersChunkForClient({
      workspaceId: params.workspaceId,
      adAccountId: params.adAccountId,
      segmentId,
      emails: chunk,
    });
    succeededCount += res.succeeded;
    failedCount += res.failed;
  }
  return {
    remoteAudienceId: segmentId,
    succeededCount,
    failedCount,
  };
}

export async function syncCrmListToAudience(params: {
  workspaceId: string;
  provider: CrmProvider;
  listId: string;
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
}): Promise<CrmAudienceSyncResult> {
  if (!params.adAccountId.trim()) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "Target Ad Account ID is required."
    );
  }
  const audienceName = params.audienceName.trim();
  if (!audienceName) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "Audience name is required."
    );
  }

  // 1. Fetch contact emails strictly in memory (never logged/saved)
  const rawEmails =
    params.provider === "hubspot"
      ? await fetchHubSpotListEmailsInMemory(params.workspaceId, params.listId)
      : await fetchZohoListEmailsInMemory(params.workspaceId, params.listId);

  // 2. Hash PII strictly in memory (zero retention)
  const { hashes, skippedInvalid } = hashEmailsInMemory(rawEmails);
  if (hashes.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "No valid email contacts were found in the selected CRM list."
    );
  }

  // 3. Push hashed audience to Meta or LinkedIn
  const { remoteAudienceId, succeededCount, failedCount } =
    await pushEmailsToAdPlatform({
      workspaceId: params.workspaceId,
      emails: rawEmails,
      hashes,
      destination: params.destination,
      adAccountId: params.adAccountId,
      audienceName,
    });

  const result: CrmAudienceSyncResult = {
    provider: params.provider,
    destination: params.destination,
    audienceName,
    remoteAudienceId,
    fetchedCount: rawEmails.length,
    validHashedCount: hashes.length,
    skippedInvalidCount: skippedInvalid,
    succeededCount,
    failedCount,
    syncedAt: new Date().toISOString(),
  };

  // Best-effort zero-retention metadata log (counts and IDs only, never emails or hashes)
  try {
    await recordCrmSyncHistory({
      workspaceId: params.workspaceId,
      provider: result.provider,
      listId: params.listId,
      destination: result.destination,
      adAccountId: params.adAccountId.trim(),
      audienceName: result.audienceName,
      remoteAudienceId: result.remoteAudienceId,
      fetchedCount: result.fetchedCount,
      validHashedCount: result.validHashedCount,
      skippedInvalidCount: result.skippedInvalidCount,
      succeededCount: result.succeededCount,
      failedCount: result.failedCount,
      syncedAt: result.syncedAt,
    });
  } catch {
    // Non-fatal: audience sync already succeeded on the ad platform.
  }

  return result;
}


/**
 * Zapier path: emails arrive in the request body, are hashed in memory and
 * pushed straight to Meta / LinkedIn. Nothing but counts and audience IDs is
 * stored. Repeated Zap runs append to the same remote audience.
 */
export async function syncEmailsToAudience(params: {
  workspaceId: string;
  emails: string[];
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
  existingAudienceId?: string;
}): Promise<CrmAudienceSyncResult> {
  const adAccountId = params.adAccountId.trim();
  const audienceName = params.audienceName.trim();
  if (!adAccountId || !audienceName) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "adAccountId and audienceName are required."
    );
  }

  const { hashes, skippedInvalid } = hashEmailsInMemory(params.emails);
  if (hashes.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "No valid email addresses were received."
    );
  }

  const mappedId =
    params.existingAudienceId?.trim() ||
    (await getMappedZapierAudience({
      workspaceId: params.workspaceId,
      destination: params.destination,
      adAccountId,
      audienceName,
    }));

  let remoteAudienceId = mappedId ?? "";
  let succeededCount = 0;
  let failedCount = 0;

  if (params.destination === "meta") {
    if (mappedId) {
      const token = await resolveMetaAdsToken(params.workspaceId);
      if (!token) {
        throw new CrmServiceError(
          400,
          "destination_not_connected",
          "Meta Ad Account token is not connected. Connect Meta Ads under Social Integrations first."
        );
      }
      const res = await uploadHashesToMetaAudience(token, mappedId, hashes);
      succeededCount = res.succeeded;
      failedCount = res.failed;
    } else {
      const res = await syncHashesToMetaCustomAudience({
        workspaceId: params.workspaceId,
        adAccountId,
        audienceName,
        hashes,
      });
      remoteAudienceId = res.audienceId;
      succeededCount = res.succeeded;
      failedCount = res.failed;
    }
  } else {
    if (!mappedId) {
      const { segmentId } = await createAudienceForClient({
        workspaceId: params.workspaceId,
        adAccountId,
        audienceName,
        audienceType: "contact_list",
      });
      remoteAudienceId = segmentId;
    }
    // LinkedIn helper hashes internally, so raw emails stay in memory only.
    for (let i = 0; i < params.emails.length; i += 1000) {
      const res = await addUsersChunkForClient({
        workspaceId: params.workspaceId,
        adAccountId,
        segmentId: remoteAudienceId,
        emails: params.emails.slice(i, i + 1000),
      });
      succeededCount += res.succeeded;
      failedCount += res.failed;
    }
  }

  if (!mappedId && remoteAudienceId) {
    try {
      await saveMappedZapierAudience({
        workspaceId: params.workspaceId,
        destination: params.destination,
        adAccountId,
        audienceName,
        remoteAudienceId,
      });
    } catch {
      // Non-fatal: next run will simply create a fresh audience.
    }
  }

  const result: CrmAudienceSyncResult = {
    provider: "zapier",
    destination: params.destination,
    audienceName,
    remoteAudienceId,
    fetchedCount: params.emails.length,
    validHashedCount: hashes.length,
    skippedInvalidCount: skippedInvalid,
    succeededCount,
    failedCount,
    syncedAt: new Date().toISOString(),
  };

  try {
    await recordCrmSyncHistory({
      workspaceId: params.workspaceId,
      provider: "zapier",
      listId: "zapier",
      destination: result.destination,
      adAccountId,
      audienceName: result.audienceName,
      remoteAudienceId: result.remoteAudienceId,
      fetchedCount: result.fetchedCount,
      validHashedCount: result.validHashedCount,
      skippedInvalidCount: result.skippedInvalidCount,
      succeededCount: result.succeededCount,
      failedCount: result.failedCount,
      syncedAt: result.syncedAt,
    });
  } catch {
    // Non-fatal metadata log.
  }

  return result;
}

/**
 * Syncs an already-imported CRM report's email list to Meta Custom Audiences
 * or LinkedIn Matched Audiences, hashing emails in memory before upload.
 */
export async function syncDirectEmailsToAudience(params: {
  workspaceId: string;
  provider: CrmSyncSource;
  reportId: string;
  emails: string[];
  destination: CrmSyncDestination;
  adAccountId: string;
  audienceName: string;
}): Promise<CrmAudienceSyncResult> {
  const adAccountId = params.adAccountId.trim();
  const audienceName = params.audienceName.trim();
  if (!adAccountId || !audienceName) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "adAccountId and audienceName are required."
    );
  }

  const { hashes, skippedInvalid } = hashEmailsInMemory(params.emails);
  if (hashes.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "No valid email addresses were found in the imported CRM report."
    );
  }

  const { remoteAudienceId, succeededCount, failedCount } =
    await pushEmailsToAdPlatform({
      workspaceId: params.workspaceId,
      emails: params.emails,
      hashes,
      destination: params.destination,
      adAccountId,
      audienceName,
    });

  const result: CrmAudienceSyncResult = {
    provider: params.provider,
    destination: params.destination,
    audienceName,
    remoteAudienceId,
    fetchedCount: params.emails.length,
    validHashedCount: hashes.length,
    skippedInvalidCount: skippedInvalid,
    succeededCount,
    failedCount,
    syncedAt: new Date().toISOString(),
  };

  try {
    await recordCrmSyncHistory({
      workspaceId: params.workspaceId,
      provider: params.provider,
      listId: params.reportId,
      destination: result.destination,
      adAccountId,
      audienceName: result.audienceName,
      remoteAudienceId: result.remoteAudienceId,
      fetchedCount: result.fetchedCount,
      validHashedCount: result.validHashedCount,
      skippedInvalidCount: result.skippedInvalidCount,
      succeededCount: result.succeededCount,
      failedCount: result.failedCount,
      syncedAt: result.syncedAt,
    });
  } catch {
    // Non-fatal metadata log.
  }

  return result;
}
