import crypto from "crypto";
import { ObjectId } from "mongodb";
import {
  ClientByosStorageRequiredError,
  getClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import { getCollections } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { storageRouter } from "@/Backend/Storage/core";
import {
  deleteDriveRecordById,
  getDriveJsonRecord,
  listDriveJsonRecords,
  resolveConnectedDriveOrg,
  saveDriveJsonRecord,
} from "@/Backend/Storage/Google Drive";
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
  _clientEmail?: string
): Promise<ConnectedSocialTarget[]> {
  void _clientEmail;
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
    linkedInStore.getAdAccountsByWorkspace(workspaceId).catch(() => []),
    linkedInStore.getOrganizationPagesByWorkspace(workspaceId).catch(() => []),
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
  storageOrgId?: string;
  workspaceSlug?: string;
}): Promise<CampaignRecord[]> {
  const byos = await getClientByosDbContext({
    storageOrgId: params.storageOrgId,
    workspaceId: params.workspaceId,
    workspaceSlug: params.workspaceSlug,
  });

  if (byos) {
    const filter: Record<string, unknown> = {
      workspaceId: { $in: byos.acceptedWorkspaceIds },
    };
    if (params.channel && params.channel !== "all") {
      filter.channel = params.channel;
    }
    if (params.status && params.status !== "all") {
      filter.status = params.status;
    }

    return byos.db
      .collection<StoredCampaignDoc>(COLLECTION_NAME)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
  }

  const driveOrgId = await resolveConnectedDriveOrg({
    storageOrgId: params.storageOrgId,
    workspaceId: params.workspaceId,
    workspaceSlug: params.workspaceSlug,
  });
  if (!driveOrgId) return [];

  const driveRows = await listDriveJsonRecords<CampaignRecord>(
    driveOrgId,
    "campaigns"
  ).catch(() => []);
  return driveRows.filter((row) => {
    if (params.channel && params.channel !== "all" && row.channel !== params.channel) {
      return false;
    }
    if (params.status && params.status !== "all" && row.status !== params.status) {
      return false;
    }
    return true;
  });
}

export async function getCampaignById(
  workspaceId: string,
  campaignId: string,
  options?: { storageOrgId?: string; workspaceSlug?: string }
): Promise<CampaignRecord | null> {
  const byos = await getClientByosDbContext({
    storageOrgId: options?.storageOrgId,
    workspaceId,
    workspaceSlug: options?.workspaceSlug,
  });
  if (byos) {
    const doc = await byos.db
      .collection<StoredCampaignDoc>(COLLECTION_NAME)
      .findOne(
        { workspaceId: { $in: byos.acceptedWorkspaceIds }, id: campaignId },
        { projection: { _id: 0 } }
      );
    if (doc) return doc;
  }

  const driveOrgId = await resolveConnectedDriveOrg({
    storageOrgId: options?.storageOrgId,
    workspaceId,
    workspaceSlug: options?.workspaceSlug,
  });
  if (!driveOrgId) return null;
  return getDriveJsonRecord<CampaignRecord>(
    driveOrgId,
    "campaigns",
    campaignId
  ).catch(() => null);
}

export async function createCampaign(
  input: CreateCampaignInput & { workspaceSlug?: string }
): Promise<CampaignRecord> {
  const [byos, driveOrgId] = await Promise.all([
    getClientByosDbContext({
      storageOrgId: input.storageOrgId,
      workspaceId: input.workspaceId,
      workspaceSlug: input.workspaceSlug,
    }),
    resolveConnectedDriveOrg({
      storageOrgId: input.storageOrgId,
      workspaceId: input.workspaceId,
      workspaceSlug: input.workspaceSlug,
    }),
  ]);

  if (!byos && !driveOrgId) {
    throw new ClientByosStorageRequiredError(
      "No BYOS storage connected. Connect MongoDB or Google Drive under Storage first."
    );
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

  if (byos) {
    await byos.db
      .collection<StoredCampaignDoc>(COLLECTION_NAME)
      .insertOne({ ...record });
  }

  if (driveOrgId) {
    await saveDriveJsonRecord(driveOrgId, "campaigns", record.id, {
      ...record,
    });
  }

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
  storageOrgId?: string;
  workspaceSlug?: string;
}): Promise<CampaignRecord | null> {
  return updateCampaign({
    workspaceId: params.workspaceId,
    campaignId: params.campaignId,
    status: params.status,
    storageOrgId: params.storageOrgId,
    workspaceSlug: params.workspaceSlug,
  });
}

export async function updateCampaign(
  input: import("./campaigns.types").UpdateCampaignInput & {
    storageOrgId?: string;
    workspaceSlug?: string;
  }
): Promise<CampaignRecord | null> {
  const [byos, driveOrgId] = await Promise.all([
    getClientByosDbContext({
      storageOrgId: input.storageOrgId,
      workspaceId: input.workspaceId,
      workspaceSlug: input.workspaceSlug,
    }),
    resolveConnectedDriveOrg({
      storageOrgId: input.storageOrgId,
      workspaceId: input.workspaceId,
      workspaceSlug: input.workspaceSlug,
    }),
  ]);
  if (!byos && !driveOrgId) return null;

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

  let updated: CampaignRecord | null = null;
  if (byos) {
    updated = await byos.db
      .collection<StoredCampaignDoc>(COLLECTION_NAME)
      .findOneAndUpdate(
        { workspaceId: { $in: byos.acceptedWorkspaceIds }, id: input.campaignId },
        { $set: setFields },
        { returnDocument: "after", projection: { _id: 0 } }
      );
  }

  if (driveOrgId) {
    const existingDrive =
      updated ??
      (await getDriveJsonRecord<CampaignRecord>(
        driveOrgId,
        "campaigns",
        input.campaignId
      ).catch(() => null));
    if (existingDrive) {
      const merged: CampaignRecord = {
        ...existingDrive,
        ...setFields,
      };
      await saveDriveJsonRecord(driveOrgId, "campaigns", merged.id, {
        ...merged,
      }).catch(() => {});
      if (!updated) updated = merged;
    }
  }

  return updated;
}

export async function deleteCampaign(params: {
  workspaceId: string;
  campaignId: string;
  storageOrgId?: string;
  workspaceSlug?: string;
}): Promise<boolean> {
  const [byos, driveOrgId] = await Promise.all([
    getClientByosDbContext({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
    resolveConnectedDriveOrg({
      storageOrgId: params.storageOrgId,
      workspaceId: params.workspaceId,
      workspaceSlug: params.workspaceSlug,
    }),
  ]);
  if (!byos && !driveOrgId) return false;

  let deleted = false;
  if (byos) {
    const result = await byos.db
      .collection<StoredCampaignDoc>(COLLECTION_NAME)
      .deleteOne({
        workspaceId: { $in: byos.acceptedWorkspaceIds },
        id: params.campaignId,
      });
    deleted = result.deletedCount > 0;
  }

  if (driveOrgId) {
    const driveDeleted = await deleteDriveRecordById(
      driveOrgId,
      "campaigns",
      params.campaignId
    ).catch(() => false);
    deleted = deleted || driveDeleted;
  }

  return deleted;
}

