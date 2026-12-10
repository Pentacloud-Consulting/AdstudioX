import { ObjectId } from "mongodb";
import {
  getCollections,
  PublishBatchDoc,
  PublishBatchStatus,
  PublishRecordDoc,
} from "@/Backend/DB/models";
import { getWorkspaceMediaAssets } from "@/Backend/Media/storage";
import { publishToFacebookPage } from "@/Backend/Meta/facebookPublisher";
import { MetaApiError } from "@/Backend/Meta/graphClient";
import { publishToInstagramAccount } from "@/Backend/Meta/instagramPublisher";
import { updateConnectionOnMetaFailure } from "@/Backend/Meta/oauth";
import {
  SerializedPublishBatch,
  serializePublishBatch,
} from "@/Backend/Publisher/draftsAndHistory";
import { safeLog } from "@/Backend/Security/logger";

export interface PublishRequestPayload {
  workspaceId: string;
  userId: string;
  idempotencyKey: string;
  draftId?: string | null;
  content: string;
  platformContents?: {
    facebook?: string;
    instagram?: string;
  };
  selectedConnectionIds: string[];
  mediaAssetIds: string[];
  requestOrigin?: string;
}

export async function executeMultiPlatformPublish(
  params: PublishRequestPayload
): Promise<{ batch: SerializedPublishBatch; deduplicated: boolean }> {
  const trimmedKey = params.idempotencyKey.trim();
  if (!trimmedKey || trimmedKey.length < 8) {
    throw new Error("A valid idempotencyKey is required to prevent duplicate posts.");
  }
  if (params.selectedConnectionIds.length === 0) {
    throw new Error("Select at least one connected account to publish.");
  }

  const { socialConnections, publishBatches, publishRecords } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const usrId = new ObjectId(params.userId);

  // 1. Idempotency check: return existing batch if same workspace + idempotencyKey already ran
  const existingBatch = await publishBatches.findOne({
    workspaceId: wsId,
    idempotencyKey: trimmedKey,
  });
  if (existingBatch && existingBatch._id) {
    const existingRecords = await publishRecords
      .find({ workspaceId: wsId, batchId: existingBatch._id })
      .sort({ createdAt: 1 })
      .toArray();
    return {
      batch: serializePublishBatch(existingBatch, existingRecords),
      deduplicated: true,
    };
  }

  // 2. Verify all selected connections belong to the authenticated workspace
  const validConnIds = params.selectedConnectionIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validConnIds.length !== params.selectedConnectionIds.length) {
    throw new Error("One or more selected connection IDs are invalid.");
  }

  const connections = await socialConnections
    .find({
      _id: { $in: validConnIds },
      workspaceId: wsId,
    })
    .toArray();

  if (connections.length !== validConnIds.length) {
    throw new Error(
      "Unauthorized: one or more selected social accounts do not belong to your workspace."
    );
  }

  // 3. Verify all media assets belong to the authenticated workspace
  const mediaAssets = await getWorkspaceMediaAssets(
    params.workspaceId,
    params.mediaAssetIds
  );

  // 4. Create batch record atomically (guards concurrent duplicate requests via unique index)
  const now = new Date();
  const batchDoc: PublishBatchDoc = {
    workspaceId: wsId,
    userId: usrId,
    idempotencyKey: trimmedKey,
    draftId: params.draftId || null,
    content: params.content,
    mediaAssetIds: params.mediaAssetIds,
    status: "processing",
    createdAt: now,
    completedAt: null,
  };

  let batchId: ObjectId;
  try {
    const insertRes = await publishBatches.insertOne(batchDoc);
    batchId = insertRes.insertedId;
  } catch (err) {
    // Handle race condition where identical idempotencyKey was inserted milliseconds earlier
    const raced = await publishBatches.findOne({
      workspaceId: wsId,
      idempotencyKey: trimmedKey,
    });
    if (raced && raced._id) {
      const racedRecords = await publishRecords
        .find({ workspaceId: wsId, batchId: raced._id })
        .sort({ createdAt: 1 })
        .toArray();
      return {
        batch: serializePublishBatch(raced, racedRecords),
        deduplicated: true,
      };
    }
    throw err;
  }

  // 5. Execute each selected account independently so partial success is preserved
  const settled = await Promise.allSettled(
    connections.map(async (conn): Promise<PublishRecordDoc> => {
      const recNow = new Date();
      const customCaption = params.platformContents?.[conn.platform];
      const targetContent =
        typeof customCaption === "string" && customCaption.trim().length > 0
          ? customCaption
          : params.content;
      const baseRecord: PublishRecordDoc = {
        batchId,
        workspaceId: wsId,
        userId: usrId,
        connectionId: conn._id!,
        platform: conn.platform,
        externalAccountId: conn.externalAccountId,
        accountName: conn.accountName,
        content: targetContent,
        mediaRefs: params.mediaAssetIds,
        status: "pending",
        createdAt: recNow,
      };

      const recInsert = await publishRecords.insertOne(baseRecord);
      const recordId = recInsert.insertedId;

      if (conn.status !== "connected") {
        const msg = `Account "${conn.accountName}" is currently ${conn.status}. Please reconnect it in Social Integrations.`;
        await publishRecords.updateOne(
          { _id: recordId, workspaceId: wsId },
          {
            $set: {
              status: "failed",
              errorCode: "CONNECTION_INACTIVE",
              errorMessage: msg,
            },
          }
        );
        return {
          ...baseRecord,
          _id: recordId,
          status: "failed",
          errorCode: "CONNECTION_INACTIVE",
          errorMessage: msg,
        };
      }

      try {
        if (conn.platform === "facebook") {
          const fbRes = await publishToFacebookPage({
            connection: conn,
            content: targetContent,
            mediaAssets,
          });
          const publishedAt = new Date();
          await publishRecords.updateOne(
            { _id: recordId, workspaceId: wsId },
            {
              $set: {
                status: "published",
                metaPostId: fbRes.metaPostId,
                postUrl: fbRes.postUrl,
                publishedAt,
              },
            }
          );
          return {
            ...baseRecord,
            _id: recordId,
            status: "published",
            metaPostId: fbRes.metaPostId,
            postUrl: fbRes.postUrl,
            publishedAt,
          };
        }

        const igRes = await publishToInstagramAccount({
          connection: conn,
          content: targetContent,
          mediaAssets,
          requestOrigin: params.requestOrigin,
        });
        const publishedAt = new Date();
        await publishRecords.updateOne(
          { _id: recordId, workspaceId: wsId },
          {
            $set: {
              status: "published",
              metaPostId: igRes.metaPostId,
              metaContainerId: igRes.metaContainerId,
              postUrl: igRes.postUrl,
              publishedAt,
            },
          }
        );
        return {
          ...baseRecord,
          _id: recordId,
          status: "published",
          metaPostId: igRes.metaPostId,
          metaContainerId: igRes.metaContainerId,
          postUrl: igRes.postUrl,
          publishedAt,
        };
      } catch (err) {
        await updateConnectionOnMetaFailure(conn._id!, wsId, err);

        const errorCode =
          err instanceof MetaApiError && err.code !== null
            ? String(err.code)
            : "PUBLISH_FAILED";
        const errorMessage =
          err instanceof Error
            ? err.message
            : "Publishing failed due to an unexpected error.";

        safeLog("warn", "publisher.account.failed", {
          workspaceId: params.workspaceId,
          platform: conn.platform,
          externalAccountId: conn.externalAccountId,
          errorCode,
          errorMessage,
        });

        await publishRecords.updateOne(
          { _id: recordId, workspaceId: wsId },
          {
            $set: {
              status: "failed",
              errorCode,
              errorMessage,
            },
          }
        );

        return {
          ...baseRecord,
          _id: recordId,
          status: "failed",
          errorCode,
          errorMessage,
        };
      }
    })
  );

  const finalRecords: PublishRecordDoc[] = settled.map((res, idx) => {
    if (res.status === "fulfilled") return res.value;
    const conn = connections[idx];
    return {
      batchId,
      workspaceId: wsId,
      userId: usrId,
      connectionId: conn._id!,
      platform: conn.platform,
      externalAccountId: conn.externalAccountId,
      accountName: conn.accountName,
      content: params.content,
      mediaRefs: params.mediaAssetIds,
      status: "failed",
      errorCode: "INTERNAL_ERROR",
      errorMessage:
        res.reason instanceof Error
          ? res.reason.message
          : "Unexpected publishing error.",
      createdAt: new Date(),
    };
  });

  const publishedCount = finalRecords.filter(
    (r) => r.status === "published"
  ).length;
  let batchStatus: PublishBatchStatus = "failed";
  if (publishedCount === finalRecords.length) {
    batchStatus = "succeeded";
  } else if (publishedCount > 0) {
    batchStatus = "partial";
  }

  const completedAt = new Date();
  await publishBatches.updateOne(
    { _id: batchId, workspaceId: wsId },
    { $set: { status: batchStatus, completedAt } }
  );

  return {
    batch: serializePublishBatch(
      { ...batchDoc, _id: batchId, status: batchStatus, completedAt },
      finalRecords
    ),
    deduplicated: false,
  };
}

