import { ObjectId } from "mongodb";
import {
  getCollections,
  PostDraftDoc,
  PostDraftMediaItem,
  PublishBatchDoc,
  PublishRecordDoc,
  SocialPlatform,
} from "@/Backend/DB/models";
import {
  SanitizedMediaAsset,
  sanitizeMediaAsset,
} from "@/Backend/Media/storage";

export interface HydratedDraft {
  id: string;
  title: string;
  content: string;
  targetPlatforms: SocialPlatform[];
  selectedConnectionIds: string[];
  mediaAssets: SanitizedMediaAsset[];
  createdAt: string;
  updatedAt: string;
}

export interface SerializedPublishRecord {
  id: string;
  batchId: string;
  connectionId: string;
  platform: SocialPlatform;
  externalAccountId: string;
  accountName: string;
  content: string;
  mediaRefs: string[];
  metaPostId?: string | null;
  postUrl?: string | null;
  status: PublishRecordDoc["status"];
  errorCode?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  publishedAt?: string | null;
}

export interface SerializedPublishBatch {
  id: string;
  idempotencyKey: string;
  draftId?: string | null;
  content: string;
  mediaAssetIds: string[];
  status: PublishBatchDoc["status"];
  createdAt: string;
  completedAt?: string | null;
  records: SerializedPublishRecord[];
}

async function hydrateDrafts(
  workspaceId: ObjectId,
  drafts: PostDraftDoc[]
): Promise<HydratedDraft[]> {
  if (drafts.length === 0) return [];
  const { mediaAssets } = await getCollections();
  const allAssetIds = Array.from(
    new Set(
      drafts
        .flatMap((d) => d.mediaItems.map((m) => m.assetId))
        .filter((id) => ObjectId.isValid(id))
    )
  ).map((id) => new ObjectId(id));

  const assetDocs =
    allAssetIds.length > 0
      ? await mediaAssets
          .find({ _id: { $in: allAssetIds }, workspaceId })
          .toArray()
      : [];
  const assetMap = new Map(
    assetDocs.map((a) => [a._id!.toHexString(), sanitizeMediaAsset(a)])
  );

  return drafts.map((d) => {
    const sortedMedia = [...(d.mediaItems || [])]
      .sort((a, b) => a.order - b.order)
      .map((item) => assetMap.get(item.assetId))
      .filter((a): a is SanitizedMediaAsset => Boolean(a));

    return {
      id: d._id!.toHexString(),
      title: d.title,
      content: d.content,
      targetPlatforms: d.targetPlatforms || [],
      selectedConnectionIds: d.selectedConnectionIds || [],
      mediaAssets: sortedMedia,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });
}

export async function listWorkspaceDrafts(
  workspaceId: string
): Promise<HydratedDraft[]> {
  const { postDrafts } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const docs = await postDrafts
    .find({ workspaceId: wsId })
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();
  return hydrateDrafts(wsId, docs);
}

export async function createWorkspaceDraft(params: {
  workspaceId: string;
  userId: string;
  title?: string;
  content: string;
  targetPlatforms: SocialPlatform[];
  selectedConnectionIds: string[];
  mediaAssetIds: string[];
}): Promise<HydratedDraft> {
  const { postDrafts, mediaAssets } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const now = new Date();

  // Verify any referenced media assets belong to this workspace
  const validObjIds = params.mediaAssetIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const ownedAssets =
    validObjIds.length > 0
      ? await mediaAssets
          .find({ _id: { $in: validObjIds }, workspaceId: wsId })
          .toArray()
      : [];
  const ownedSet = new Set(ownedAssets.map((a) => a._id!.toHexString()));

  const mediaItems: PostDraftMediaItem[] = params.mediaAssetIds
    .filter((id) => ownedSet.has(id))
    .map((assetId, idx) => ({ assetId, order: idx }));

  const derivedTitle =
    params.title?.trim() ||
    params.content.trim().slice(0, 48) ||
    "Untitled Campaign Draft";

  const doc: PostDraftDoc = {
    workspaceId: wsId,
    createdByUserId: new ObjectId(params.userId),
    title: derivedTitle,
    content: params.content,
    targetPlatforms: params.targetPlatforms,
    selectedConnectionIds: params.selectedConnectionIds,
    mediaItems,
    createdAt: now,
    updatedAt: now,
  };

  const res = await postDrafts.insertOne(doc);
  const [hydrated] = await hydrateDrafts(wsId, [{ ...doc, _id: res.insertedId }]);
  return hydrated;
}

export async function updateWorkspaceDraft(params: {
  workspaceId: string;
  draftId: string;
  title?: string;
  content: string;
  targetPlatforms: SocialPlatform[];
  selectedConnectionIds: string[];
  mediaAssetIds: string[];
}): Promise<HydratedDraft | null> {
  if (!ObjectId.isValid(params.draftId)) return null;
  const { postDrafts, mediaAssets } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const draftObjId = new ObjectId(params.draftId);

  const validObjIds = params.mediaAssetIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));
  const ownedAssets =
    validObjIds.length > 0
      ? await mediaAssets
          .find({ _id: { $in: validObjIds }, workspaceId: wsId })
          .toArray()
      : [];
  const ownedSet = new Set(ownedAssets.map((a) => a._id!.toHexString()));

  const mediaItems: PostDraftMediaItem[] = params.mediaAssetIds
    .filter((id) => ownedSet.has(id))
    .map((assetId, idx) => ({ assetId, order: idx }));

  const derivedTitle =
    params.title?.trim() ||
    params.content.trim().slice(0, 48) ||
    "Untitled Campaign Draft";

  const updated = await postDrafts.findOneAndUpdate(
    { _id: draftObjId, workspaceId: wsId },
    {
      $set: {
        title: derivedTitle,
        content: params.content,
        targetPlatforms: params.targetPlatforms,
        selectedConnectionIds: params.selectedConnectionIds,
        mediaItems,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) return null;
  const [hydrated] = await hydrateDrafts(wsId, [updated]);
  return hydrated;
}

export async function deleteWorkspaceDraft(
  workspaceId: string,
  draftId: string
): Promise<boolean> {
  if (!ObjectId.isValid(draftId)) return false;
  const { postDrafts } = await getCollections();
  const res = await postDrafts.deleteOne({
    _id: new ObjectId(draftId),
    workspaceId: new ObjectId(workspaceId),
  });
  return res.deletedCount > 0;
}

export function serializePublishBatch(
  batch: PublishBatchDoc,
  records: PublishRecordDoc[]
): SerializedPublishBatch {
  return {
    id: batch._id!.toHexString(),
    idempotencyKey: batch.idempotencyKey,
    draftId: batch.draftId || null,
    content: batch.content,
    mediaAssetIds: batch.mediaAssetIds || [],
    status: batch.status,
    createdAt: batch.createdAt.toISOString(),
    completedAt: batch.completedAt ? batch.completedAt.toISOString() : null,
    records: records.map((r) => ({
      id: r._id!.toHexString(),
      batchId: r.batchId.toHexString(),
      connectionId: r.connectionId.toHexString(),
      platform: r.platform,
      externalAccountId: r.externalAccountId,
      accountName: r.accountName,
      content: r.content,
      mediaRefs: r.mediaRefs || [],
      metaPostId: r.metaPostId || null,
      postUrl: r.postUrl || null,
      status: r.status,
      errorCode: r.errorCode || null,
      errorMessage: r.errorMessage || null,
      createdAt: r.createdAt.toISOString(),
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
    })),
  };
}

export async function listWorkspacePublishingHistory(
  workspaceId: string
): Promise<SerializedPublishBatch[]> {
  const { publishBatches, publishRecords } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const batches = await publishBatches
    .find({ workspaceId: wsId })
    .sort({ createdAt: -1 })
    .limit(40)
    .toArray();

  if (batches.length === 0) return [];
  const batchIds = batches.map((b) => b._id!);
  const records = await publishRecords
    .find({ workspaceId: wsId, batchId: { $in: batchIds } })
    .sort({ createdAt: 1 })
    .toArray();

  const recordsByBatch = new Map<string, PublishRecordDoc[]>();
  for (const r of records) {
    const key = r.batchId.toHexString();
    const arr = recordsByBatch.get(key) || [];
    arr.push(r);
    recordsByBatch.set(key, arr);
  }

  return batches.map((b) =>
    serializePublishBatch(b, recordsByBatch.get(b._id!.toHexString()) || [])
  );
}

