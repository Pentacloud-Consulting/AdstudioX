import { ObjectId } from "mongodb";
import {
  getLinkedInCollections,
  type LinkedInAdAccountDoc,
  type LinkedInConnectionDoc,
  type LinkedInPageDoc,
} from "@/Backend/DB/linkedinModels";
import { toWorkspaceObjectId } from "./context";
import type { LinkedInAppKey } from "./config";
import type {
  LinkedInAdAccountRecord,
  LinkedInAudienceMetadataRecord,
  LinkedInConnectionRecord,
  LinkedInOrganizationPageRecord,
  LinkedInStore,
} from "./store";

const DEFAULT_REFRESH_BATCH_LIMIT = 25;
const DEFAULT_REFRESH_LOCK_MS = 5 * 60 * 1000;

function toConnectionRecord(doc: LinkedInConnectionDoc): LinkedInConnectionRecord {
  return {
    id: doc._id ? doc._id.toHexString() : "",
    workspaceId: doc.workspaceId.toHexString(),
    appKey: doc.appKey,
    connectedByUserId: doc.connectedByUserId,
    encryptedAccessToken: doc.encryptedAccessToken,
    encryptedRefreshToken: doc.encryptedRefreshToken,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    refreshedAt: doc.lastRefreshedAt ? doc.lastRefreshedAt.toISOString() : null,
    accessTokenExpiresAt: doc.accessTokenExpiresAt.toISOString(),
    refreshTokenExpiresAt: doc.refreshTokenExpiresAt
      ? doc.refreshTokenExpiresAt.toISOString()
      : null,
    grantedScopes: doc.grantedScopes,
    status: doc.status === "disconnected" ? "needs_reconnect" : doc.status,
    lastError: doc.lastError ?? null,
    personUrn: doc.personUrn ?? null,
  };
}

function toAdAccountRecord(doc: LinkedInAdAccountDoc): LinkedInAdAccountRecord {
  return {
    id: doc._id ? doc._id.toHexString() : "",
    connectionId: doc.connectionId.toHexString(),
    workspaceId: doc.workspaceId.toHexString(),
    accountId: doc.accountId,
    urn: doc.urn,
    name: doc.name,
    status: doc.status,
    currency: doc.currency,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toPageRecord(doc: LinkedInPageDoc): LinkedInOrganizationPageRecord {
  return {
    id: doc._id ? doc._id.toHexString() : "",
    connectionId: doc.connectionId.toHexString(),
    workspaceId: doc.workspaceId.toHexString(),
    organizationId: doc.organizationId,
    urn: doc.urn,
    name: doc.name,
    vanityName: doc.vanityName ?? null,
    logoUrl: doc.logoUrl ?? null,
    role: doc.role,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const mongoLinkedInStore: LinkedInStore = {
  async upsertConnection(input) {
    const { linkedinConnections } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(input.workspaceId);
    const now = new Date();
    const existing = await linkedinConnections.findOne({
      workspaceId: workspaceObjectId,
      appKey: input.appKey,
    });

    const lastRefreshedAt =
      input.refreshedAt !== undefined
        ? input.refreshedAt
          ? new Date(input.refreshedAt)
          : null
        : existing?.lastRefreshedAt ?? null;

    const result = await linkedinConnections.findOneAndUpdate(
      { workspaceId: workspaceObjectId, appKey: input.appKey },
      {
        $set: {
          connectedByUserId:
            input.connectedByUserId ?? existing?.connectedByUserId ?? "system",
          encryptedAccessToken: input.encryptedAccessToken,
          encryptedRefreshToken: input.encryptedRefreshToken,
          accessTokenExpiresAt: new Date(input.accessTokenExpiresAt),
          refreshTokenExpiresAt: input.refreshTokenExpiresAt
            ? new Date(input.refreshTokenExpiresAt)
            : null,
          grantedScopes: input.grantedScopes,
          status: input.status ?? "connected",
          lastError: input.lastError ?? null,
          lastRefreshedAt,
          refreshLockedUntil: null,
          personUrn:
            input.personUrn !== undefined
              ? input.personUrn
              : existing?.personUrn ?? null,
          updatedAt: now,
        },
        $setOnInsert: {
          workspaceId: workspaceObjectId,
          appKey: input.appKey,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (!result) {
      throw new Error("Failed to persist LinkedIn connection.");
    }
    return toConnectionRecord(result);
  },

  async replaceAdAccountsForConnection(connectionId, workspaceId, accounts) {
    const { linkedinAdAccounts } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const connectionObjectId = new ObjectId(connectionId);
    const now = new Date();

    await linkedinAdAccounts.deleteMany({
      workspaceId: workspaceObjectId,
      connectionId: connectionObjectId,
    });

    const saved: LinkedInAdAccountRecord[] = [];
    for (const acc of accounts) {
      const doc = await linkedinAdAccounts.findOneAndUpdate(
        { workspaceId: workspaceObjectId, accountId: acc.accountId },
        {
          $set: {
            connectionId: connectionObjectId,
            urn: acc.urn,
            name: acc.name,
            status: acc.status,
            currency: acc.currency,
            updatedAt: now,
          },
          $setOnInsert: {
            workspaceId: workspaceObjectId,
            accountId: acc.accountId,
          },
        },
        { upsert: true, returnDocument: "after" }
      );
      if (doc) saved.push(toAdAccountRecord(doc));
    }

    return saved;
  },

  async getConnectionByWorkspace(workspaceId, appKey = "ads") {
    const { linkedinConnections } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const doc = await linkedinConnections.findOne({
      workspaceId: workspaceObjectId,
      appKey,
    });
    return doc ? toConnectionRecord(doc) : null;
  },

  async getAdAccountsByWorkspace(workspaceId) {
    const { linkedinAdAccounts } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const docs = await linkedinAdAccounts
      .find({ workspaceId: workspaceObjectId })
      .sort({ name: 1 })
      .toArray();
    return docs.map(toAdAccountRecord);
  },

  async findConnectionsEligibleForRefresh(
    appKey,
    minAgeDays = 45,
    now = new Date(),
    limit = DEFAULT_REFRESH_BATCH_LIMIT
  ) {
    const { linkedinConnections } = await getLinkedInCollections();
    const cutoff = new Date(now.getTime() - minAgeDays * 24 * 60 * 60 * 1000);

    const docs = await linkedinConnections
      .find({
        appKey,
        status: "connected",
        encryptedRefreshToken: { $ne: null },
        $and: [
          {
            $or: [
              // Never refreshed (older connections): fall back to createdAt, like the file store.
              { lastRefreshedAt: null, createdAt: { $lte: cutoff } },
              { lastRefreshedAt: { $lte: cutoff } },
            ],
          },
          {
            $or: [
              { refreshLockedUntil: null },
              { refreshLockedUntil: { $lte: now } },
            ],
          },
        ],
      })
      .sort({ lastRefreshedAt: 1, updatedAt: 1 })
      .limit(limit)
      .toArray();

    return docs.map(toConnectionRecord);
  },

  async claimConnectionForRefresh(
    connectionId,
    lockDurationMs = DEFAULT_REFRESH_LOCK_MS,
    now = new Date()
  ) {
    if (!ObjectId.isValid(connectionId)) return false;
    const { linkedinConnections } = await getLinkedInCollections();
    const lockUntil = new Date(now.getTime() + lockDurationMs);

    const claimed = await linkedinConnections.findOneAndUpdate(
      {
        _id: new ObjectId(connectionId),
        status: "connected",
        $or: [
          { refreshLockedUntil: null },
          { refreshLockedUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          refreshLockedUntil: lockUntil,
        },
      },
      { returnDocument: "after" }
    );

    return Boolean(claimed);
  },

  async releaseConnectionRefreshLock(connectionId) {
    if (!ObjectId.isValid(connectionId)) return;
    const { linkedinConnections } = await getLinkedInCollections();
    await linkedinConnections.updateOne(
      { _id: new ObjectId(connectionId) },
      { $set: { refreshLockedUntil: null } }
    );
  },

  async markConnectionNeedsReconnect(connectionId, lastError) {
    if (!ObjectId.isValid(connectionId)) return;
    const { linkedinConnections } = await getLinkedInCollections();
    await linkedinConnections.updateOne(
      { _id: new ObjectId(connectionId) },
      {
        $set: {
          status: "needs_reconnect",
          lastError: lastError ?? "Connection needs to be reauthorized.",
          refreshLockedUntil: null,
          updatedAt: new Date(),
        },
      }
    );
  },

  async deleteWorkspaceLinkedInData(workspaceId, appKey) {
    const { linkedinConnections, linkedinAdAccounts, linkedinPages } =
      await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);

    const connFilter: { workspaceId: ObjectId; appKey?: LinkedInAppKey } = {
      workspaceId: workspaceObjectId,
    };
    if (appKey) connFilter.appKey = appKey;

    const connRes = await linkedinConnections.deleteMany(connFilter);
    let deletedAccounts = 0;

    if (!appKey || appKey === "ads") {
      const accRes = await linkedinAdAccounts.deleteMany({
        workspaceId: workspaceObjectId,
      });
      deletedAccounts += accRes.deletedCount;
    }

    if (!appKey || appKey === "community") {
      const pageRes = await linkedinPages.deleteMany({
        workspaceId: workspaceObjectId,
      });
      deletedAccounts += pageRes.deletedCount;
    }

    return {
      deletedConnections: connRes.deletedCount,
      deletedAccounts,
    };
  },

  async saveAudienceMetadata(input) {
    const { linkedinAudiences } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(input.workspaceId);
    const now = new Date();

    const doc = await linkedinAudiences.findOneAndUpdate(
      { workspaceId: workspaceObjectId, segmentId: input.segmentId },
      {
        $set: {
          adAccountId: input.adAccountId,
          audienceType: input.audienceType,
          name: input.name,
          updatedAt: now,
        },
        $setOnInsert: {
          workspaceId: workspaceObjectId,
          segmentId: input.segmentId,
          createdByUserId: input.createdByUserId ?? "system",
          totalReceived: 0,
          totalValid: 0,
          totalSkippedInvalid: 0,
          totalSucceeded: 0,
          totalFailed: 0,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (!doc) {
      throw new Error("Failed to save LinkedIn audience metadata.");
    }

    const record: LinkedInAudienceMetadataRecord = {
      segmentId: doc.segmentId,
      workspaceId: doc.workspaceId.toHexString(),
      adAccountId: doc.adAccountId,
      audienceType: doc.audienceType,
      name: doc.name,
      createdByUserId: doc.createdByUserId,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      totalReceived: doc.totalReceived,
      totalValid: doc.totalValid,
      totalSkippedInvalid: doc.totalSkippedInvalid,
      totalSucceeded: doc.totalSucceeded,
      totalFailed: doc.totalFailed,
    };
    return record;
  },

  async getAudienceMetadata(workspaceId, segmentId) {
    const { linkedinAudiences } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const doc = await linkedinAudiences.findOne({
      workspaceId: workspaceObjectId,
      segmentId,
    });
    if (!doc) return null;

    return {
      segmentId: doc.segmentId,
      workspaceId: doc.workspaceId.toHexString(),
      adAccountId: doc.adAccountId,
      audienceType: doc.audienceType,
      name: doc.name,
      createdByUserId: doc.createdByUserId,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      totalReceived: doc.totalReceived,
      totalValid: doc.totalValid,
      totalSkippedInvalid: doc.totalSkippedInvalid,
      totalSucceeded: doc.totalSucceeded,
      totalFailed: doc.totalFailed,
    };
  },

  async incrementAudienceCounts(workspaceId, segmentId, delta) {
    const { linkedinAudiences } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const doc = await linkedinAudiences.findOneAndUpdate(
      { workspaceId: workspaceObjectId, segmentId },
      {
        $inc: {
          totalReceived: delta.received,
          totalValid: delta.valid,
          totalSkippedInvalid: delta.skippedInvalid,
          totalSucceeded: delta.succeeded,
          totalFailed: delta.failed,
        },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" }
    );
    if (!doc) return null;

    return {
      segmentId: doc.segmentId,
      workspaceId: doc.workspaceId.toHexString(),
      adAccountId: doc.adAccountId,
      audienceType: doc.audienceType,
      name: doc.name,
      createdByUserId: doc.createdByUserId,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      totalReceived: doc.totalReceived,
      totalValid: doc.totalValid,
      totalSkippedInvalid: doc.totalSkippedInvalid,
      totalSucceeded: doc.totalSucceeded,
      totalFailed: doc.totalFailed,
    };
  },

  async replaceOrganizationPagesForConnection(connectionId, workspaceId, pages) {
    const { linkedinPages } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const connectionObjectId = new ObjectId(connectionId);
    const now = new Date();

    await linkedinPages.deleteMany({
      workspaceId: workspaceObjectId,
      connectionId: connectionObjectId,
    });

    const saved: LinkedInOrganizationPageRecord[] = [];
    for (const page of pages) {
      const doc = await linkedinPages.findOneAndUpdate(
        { workspaceId: workspaceObjectId, organizationId: page.organizationId },
        {
          $set: {
            connectionId: connectionObjectId,
            urn: page.urn,
            name: page.name,
            vanityName: page.vanityName ?? null,
            logoUrl: page.logoUrl ?? null,
            role: page.role,
            updatedAt: now,
          },
          $setOnInsert: {
            workspaceId: workspaceObjectId,
            organizationId: page.organizationId,
          },
        },
        { upsert: true, returnDocument: "after" }
      );
      if (doc) saved.push(toPageRecord(doc));
    }

    return saved;
  },

  async getOrganizationPagesByWorkspace(workspaceId) {
    const { linkedinPages } = await getLinkedInCollections();
    const workspaceObjectId = toWorkspaceObjectId(workspaceId);
    const docs = await linkedinPages
      .find({ workspaceId: workspaceObjectId })
      .sort({ name: 1 })
      .toArray();
    return docs.map(toPageRecord);
  },
};
