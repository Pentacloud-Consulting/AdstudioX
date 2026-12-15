import crypto from "crypto";
import type { ObjectId } from "mongodb";
import { getDb, isMongoConfigured } from "@/Backend/DB/mongodb";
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
}): Promise<CreativeTemplateRecord[]> {
  if (!isMongoConfigured()) return [];

  const db = await getDb();
  const filter: Record<string, unknown> = { workspaceId: params.workspaceId };
  if (params.channel && params.channel !== "all") {
    filter.channel = params.channel;
  }

  return db
    .collection<StoredTemplateDoc>(COLLECTION_NAME)
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
}

export async function createTemplate(
  input: CreateTemplateInput
): Promise<CreativeTemplateRecord> {
  if (!isMongoConfigured()) {
    throw new Error("Connect a BYOS database before saving templates.");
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

  const db = await getDb();
  await db.collection<StoredTemplateDoc>(COLLECTION_NAME).insertOne({ ...record });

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
}): Promise<boolean> {
  if (!isMongoConfigured()) return false;

  const db = await getDb();
  const result = await db
    .collection<StoredTemplateDoc>(COLLECTION_NAME)
    .deleteOne({ workspaceId: params.workspaceId, id: params.templateId });

  return result.deletedCount > 0;
}

