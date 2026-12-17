import crypto from "crypto";
import type { ObjectId } from "mongodb";
import {
  ClientByosStorageRequiredError,
  getClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import { storageRouter } from "@/Backend/Storage/core";
import {
  deleteDriveRecordById,
  listDriveJsonRecords,
  resolveConnectedDriveOrg,
  saveDriveJsonRecord,
} from "@/Backend/Storage/Google Drive";
import {
  CHANNEL_ASPECT_PRESETS,
  type CreateTemplateInput,
  type CreativeChannel,
  type CreativeTemplateRecord,
} from "./templates.types";

const COLLECTION_NAME = "creative_templates";

interface StoredTemplateDoc extends Omit<CreativeTemplateRecord, "id"> {
  _id?: ObjectId;
  id: string;
}

export async function listTemplates(params: {
  workspaceId: string;
  channel?: CreativeChannel | "all";
  storageOrgId?: string;
  workspaceSlug?: string;
}): Promise<CreativeTemplateRecord[]> {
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

    return byos.db
      .collection<StoredTemplateDoc>(COLLECTION_NAME)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
  }

  const driveOrgId = await resolveConnectedDriveOrg({
    storageOrgId: params.storageOrgId,
    workspaceId: params.workspaceId,
    workspaceSlug: params.workspaceSlug,
  });
  if (!driveOrgId) return [];

  const driveRows = await listDriveJsonRecords<CreativeTemplateRecord>(
    driveOrgId,
    "templates"
  ).catch(() => []);
  return driveRows.filter((row) =>
    params.channel && params.channel !== "all"
      ? row.channel === params.channel
      : true
  );
}

export async function createTemplate(
  input: CreateTemplateInput & { workspaceSlug?: string }
): Promise<CreativeTemplateRecord> {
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

  const preset =
    CHANNEL_ASPECT_PRESETS.find((p) => p.id === input.presetId) ??
    CHANNEL_ASPECT_PRESETS.find((p) => p.channel === input.channel) ??
    CHANNEL_ASPECT_PRESETS[0];

  const now = new Date().toISOString();
  const record: CreativeTemplateRecord = {
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    name: input.name.trim(),
    channel: input.channel,
    presetId: preset.id,
    aspectRatio: preset.aspectRatio,
    dimensions: preset.dimensions,
    headline: input.headline.trim(),
    bodyCopy: input.bodyCopy.trim(),
    ctaLabel: input.ctaLabel.trim() || "Learn More",
    createdAt: now,
    updatedAt: now,
  };

  if (byos) {
    await byos.db
      .collection<StoredTemplateDoc>(COLLECTION_NAME)
      .insertOne({ ...record });
  }

  if (driveOrgId) {
    await saveDriveJsonRecord(driveOrgId, "templates", record.id, {
      ...record,
    });
  }

  await storageRouter
    .write(
      input.storageOrgId,
      "draft",
      {
        kind: "creative_template",
        ...record,
      },
      { id: record.id, timestamp: now }
    )
    .catch(() => {});

  return record;
}

export async function deleteTemplate(params: {
  workspaceId: string;
  templateId: string;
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

  if (!byos && !driveOrgId) {
    throw new ClientByosStorageRequiredError(
      "No BYOS storage connected. Connect MongoDB or Google Drive under Storage first."
    );
  }

  let deleted = false;
  if (byos) {
    const result = await byos.db
      .collection<StoredTemplateDoc>(COLLECTION_NAME)
      .deleteOne({
        workspaceId: { $in: byos.acceptedWorkspaceIds },
        id: params.templateId,
      });
    deleted = result.deletedCount > 0;
  }

  if (driveOrgId) {
    const driveDeleted = await deleteDriveRecordById(
      driveOrgId,
      "templates",
      params.templateId
    ).catch(() => false);
    deleted = deleted || driveDeleted;
  }

  return deleted;
}
