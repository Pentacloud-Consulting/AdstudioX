import crypto from "crypto";
import type { ObjectId } from "mongodb";
import {
  getClientByosDbContext,
  requireClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import { storageRouter } from "@/Backend/Storage/core";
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
  if (!byos) return [];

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

export async function createTemplate(
  input: CreateTemplateInput & { workspaceSlug?: string }
): Promise<CreativeTemplateRecord> {
  const byos = await requireClientByosDbContext({
    storageOrgId: input.storageOrgId,
    workspaceId: input.workspaceId,
    workspaceSlug: input.workspaceSlug,
  });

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

  await byos.db
    .collection<StoredTemplateDoc>(COLLECTION_NAME)
    .insertOne({ ...record });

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
  const byos = await requireClientByosDbContext({
    storageOrgId: params.storageOrgId,
    workspaceId: params.workspaceId,
    workspaceSlug: params.workspaceSlug,
  });

  const result = await byos.db
    .collection<StoredTemplateDoc>(COLLECTION_NAME)
    .deleteOne({
      workspaceId: { $in: byos.acceptedWorkspaceIds },
      id: params.templateId,
    });

  return result.deletedCount > 0;
}
