import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getCollections } from "@/Backend/DB/models";
import { getDb, isMongoConfigured } from "@/Backend/DB/mongodb";
import { storageRouter } from "@/Backend/Storage/core";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import type {
  CampaignChannel,
  CampaignRecord,
  CampaignStatus,
  ConnectedSocialTarget,
  CreateCampaignInput,
} from "./campaigns.types";

const COLLECTION_NAME = "campaigns";

interface StoredCampaignDoc extends Omit<CampaignRecord, "id"> {
  _id?: ObjectId;
  id: string;
}

export async function getConnectedSocialTargets(
  workspaceId: string,
  clientEmail: string
): Promise<ConnectedSocialTarget[]> {
  const targets: ConnectedSocialTarget[] = [];

  if (isMongoConfigured() && ObjectId.isValid(workspaceId)) {
    const { socialConnections } = await getCollections();
    const metaConns = await socialConnections
      .find({
        workspaceId: new ObjectId(workspaceId),
        status: "connected",
        platform: { $in: ["facebook", "instagram"] },
      })
      .toArray();

    for (const c of metaConns) {
      if (c.platform === "facebook" || c.platform === "instagram") {
        targets.push({
          id: c.externalAccountId,
          platform: c.platform,
          name: c.accountName,
          subtitle: c.username ? `@${c.username}` : c.category,
        });
      }
    }
  }

  const [adAccounts, orgPages] = await Promise.all([
    linkedInStore.getAdAccountsByClient(clientEmail).catch(() => []),
    linkedInStore.getOrganizationPagesByClient(clientEmail).catch(() => []),
  ]);

  for (const acc of adAccounts) {
    targets.push({
      id: acc.accountId,
      platform: "linkedin",
      name: acc.name,
      subtitle: `Ad Account · ${acc.currency}`,
    });
  }

  for (const page of orgPages) {
    targets.push({
      id: page.organizationId,
      platform: "linkedin",
      name: page.name,
      subtitle: page.vanityName ? `Page · ${page.vanityName}` : "LinkedIn Page",
    });
  }

  return targets;
}

export async function listCampaigns(params: {
  workspaceId: string;
  channel?: CampaignChannel | "all";
  status?: CampaignStatus | "all";
}): Promise<CampaignRecord[]> {
  if (!isMongoConfigured()) return [];

  const db = await getDb();
  const filter: Record<string, unknown> = { workspaceId: params.workspaceId };
  if (params.channel && params.channel !== "all") {
    filter.channel = params.channel;
  }
  if (params.status && params.status !== "all") {
    filter.status = params.status;
  }

  return db
    .collection<StoredCampaignDoc>(COLLECTION_NAME)
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function getCampaignById(
  workspaceId: string,
  campaignId: string
): Promise<CampaignRecord | null> {
  if (!isMongoConfigured()) return null;

  const db = await getDb();
  const doc = await db
    .collection<StoredCampaignDoc>(COLLECTION_NAME)
    .findOne(
      { workspaceId, id: campaignId },
      { projection: { _id: 0 } }
    );
  return doc ?? null;
}

export async function createCampaign(
  input: CreateCampaignInput
): Promise<CampaignRecord> {
  if (!isMongoConfigured()) {
    throw new Error("Connect a BYOS database before creating campaigns.");
  }

  const now = new Date().toISOString();
  const record: CampaignRecord = {
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    name: input.name.trim(),
    objective: input.objective.trim(),
    campaignType: input.campaignType,
    channel: input.channel,
    status: input.status ?? "active",
    budget: Number.isFinite(input.budget) ? Number(input.budget) : 0,
    currency: input.currency?.trim() || "USD",
    startDate: input.startDate,
    endDate: input.endDate,
    targetAccountId: input.targetAccountId,
    targetAccountName: input.targetAccountName,
    ...(input.adAccountId ? { adAccountId: input.adAccountId } : {}),
    ...(input.adAccountName ? { adAccountName: input.adAccountName } : {}),
    ...(input.leadFormId ? { leadFormId: input.leadFormId } : {}),
    ...(input.leadFormName ? { leadFormName: input.leadFormName } : {}),
    ...(input.mediaAssetId ? { mediaAssetId: input.mediaAssetId } : {}),
    ...(input.destinationUrl ? { destinationUrl: input.destinationUrl } : {}),
    ...(input.headline ? { headline: input.headline } : {}),
    ...(input.subtitle ? { subtitle: input.subtitle } : {}),
    ...(input.primaryText ? { primaryText: input.primaryText } : {}),
    ...(input.ctaType ? { ctaType: input.ctaType } : {}),
    ...(input.placementTarget ? { placementTarget: input.placementTarget } : {}),
    ...(input.fbAspectRatio ? { fbAspectRatio: input.fbAspectRatio } : {}),
    ...(input.igAspectRatio ? { igAspectRatio: input.igAspectRatio } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  await db.collection<StoredCampaignDoc>(COLLECTION_NAME).insertOne({ ...record });

  await storageRouter
    .write(
      input.storageOrgId,
      "draft",
      {
        kind: "campaign",
        ...record,
      },
      { id: record.id, timestamp: now }
    )
    .catch(() => {});

  return record;
}

export async function updateCampaignStatus(params: {
  workspaceId: string;
  campaignId: string;
  status: CampaignStatus;
}): Promise<CampaignRecord | null> {
  return updateCampaign({
    workspaceId: params.workspaceId,
    campaignId: params.campaignId,
    status: params.status,
  });
}

export async function updateCampaign(
  input: import("./campaigns.types").UpdateCampaignInput
): Promise<CampaignRecord | null> {
  if (!isMongoConfigured()) return null;

  const setFields: Partial<StoredCampaignDoc> = {
    updatedAt: new Date().toISOString(),
  };
  if (input.name !== undefined) setFields.name = input.name.trim();
  if (input.objective !== undefined) setFields.objective = input.objective.trim();
  if (input.campaignType !== undefined) setFields.campaignType = input.campaignType;
  if (input.channel !== undefined) setFields.channel = input.channel;
  if (input.status !== undefined) setFields.status = input.status;
  if (input.budget !== undefined && Number.isFinite(input.budget)) {
    setFields.budget = Number(input.budget);
  }
  if (input.currency !== undefined) setFields.currency = input.currency.trim() || "USD";
  if (input.startDate !== undefined) setFields.startDate = input.startDate;
  if (input.endDate !== undefined) setFields.endDate = input.endDate;
  if (input.targetAccountId !== undefined) {
    setFields.targetAccountId = input.targetAccountId;
  }
  if (input.targetAccountName !== undefined) {
    setFields.targetAccountName = input.targetAccountName;
  }
  if (input.adAccountId !== undefined) setFields.adAccountId = input.adAccountId;
  if (input.adAccountName !== undefined) setFields.adAccountName = input.adAccountName;
  if (input.leadFormId !== undefined) setFields.leadFormId = input.leadFormId;
  if (input.leadFormName !== undefined) setFields.leadFormName = input.leadFormName;
  if (input.mediaAssetId !== undefined) setFields.mediaAssetId = input.mediaAssetId;
  if (input.destinationUrl !== undefined) setFields.destinationUrl = input.destinationUrl;
  if (input.headline !== undefined) setFields.headline = input.headline;
  if (input.subtitle !== undefined) setFields.subtitle = input.subtitle;
  if (input.primaryText !== undefined) setFields.primaryText = input.primaryText;
  if (input.ctaType !== undefined) setFields.ctaType = input.ctaType;
  if (input.placementTarget !== undefined) {
    setFields.placementTarget = input.placementTarget;
  }
  if (input.fbAspectRatio !== undefined) {
    setFields.fbAspectRatio = input.fbAspectRatio;
  }
  if (input.igAspectRatio !== undefined) {
    setFields.igAspectRatio = input.igAspectRatio;
  }
  if (input.remoteCampaignId !== undefined) {
    setFields.remoteCampaignId = input.remoteCampaignId;
  }
  if (input.remoteAdSetId !== undefined) setFields.remoteAdSetId = input.remoteAdSetId;
  if (input.remoteAdId !== undefined) setFields.remoteAdId = input.remoteAdId;
  if (input.remoteStatus !== undefined) setFields.remoteStatus = input.remoteStatus;

  const db = await getDb();
  const res = await db
    .collection<StoredCampaignDoc>(COLLECTION_NAME)
    .findOneAndUpdate(
      { workspaceId: input.workspaceId, id: input.campaignId },
      { $set: setFields },
      { returnDocument: "after", projection: { _id: 0 } }
    );

  return res ?? null;
}

export async function deleteCampaign(params: {
  workspaceId: string;
  campaignId: string;
}): Promise<boolean> {
  if (!isMongoConfigured()) return false;

  const db = await getDb();
  const result = await db
    .collection<StoredCampaignDoc>(COLLECTION_NAME)
    .deleteOne({ workspaceId: params.workspaceId, id: params.campaignId });

  return result.deletedCount > 0;
}

