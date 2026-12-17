import { Collection, Db, ObjectId } from "mongodb";
import { getPlatformDb } from "@/Backend/DB/mongodb";
import type { LinkedInAppKey } from "@/Backend/lib/linkedin/config";

export type LinkedInConnectionStatus =
  | "connected"
  | "needs_reconnect"
  | "disconnected";

export type LinkedInAudienceType = "contact_list" | "company_list";
export type LinkedInUsageScope = "app" | "connection";
export type LinkedInAuditAction = "connect" | "disconnect" | "audience_create";

export interface LinkedInConnectionDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  appKey: LinkedInAppKey;
  connectedByUserId: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string | null;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date | null;
  grantedScopes: string[];
  status: LinkedInConnectionStatus;
  lastError?: string | null;
  lastRefreshedAt?: Date | null;
  refreshLockedUntil?: Date | null;
  personUrn?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LinkedInAdAccountDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectionId: ObjectId;
  accountId: string;
  urn: string;
  name: string;
  status: string;
  currency: string;
  updatedAt: Date;
}

export interface LinkedInPageDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  connectionId: ObjectId;
  organizationId: string;
  urn: string;
  name: string;
  vanityName?: string | null;
  logoUrl?: string | null;
  role: string;
  updatedAt: Date;
}

export interface LinkedInAudienceDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  segmentId: string;
  adAccountId: string;
  audienceType: LinkedInAudienceType;
  name: string;
  createdByUserId: string;
  totalReceived: number;
  totalValid: number;
  totalSkippedInvalid: number;
  totalSucceeded: number;
  totalFailed: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface LinkedInOAuthStateDoc {
  _id?: ObjectId;
  stateHash: string;
  workspaceId: ObjectId;
  userId: string;
  appKey: LinkedInAppKey;
  redirectUri: string;
  nextFlag?: string | null;
  expiresAt: Date;
  createdAt: Date;
}

export interface LinkedInApiUsageDoc {
  _id?: ObjectId;
  utcDate: string;
  appKey: LinkedInAppKey;
  scope: LinkedInUsageScope;
  connectionId: string;
  count: number;
  updatedAt: Date;
}

export interface LinkedInAuditLogDoc {
  _id?: ObjectId;
  workspaceId: ObjectId;
  userId: string;
  action: LinkedInAuditAction;
  target: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: Date;
}

const globalForLinkedInIndexes = globalThis as unknown as {
  __adstudioxLinkedInIndexesReadyForDb?: string;
};

async function ensureLinkedInIndexes(db: Db): Promise<void> {
  if (globalForLinkedInIndexes.__adstudioxLinkedInIndexesReadyForDb === db.databaseName) {
    return;
  }

  await Promise.all([
    db
      .collection("linkedin_connections")
      .createIndex({ workspaceId: 1, appKey: 1 }, { unique: true }),
    db.collection("linkedin_connections").createIndex({
      status: 1,
      appKey: 1,
      lastRefreshedAt: 1,
      refreshLockedUntil: 1,
    }),
    db
      .collection("linkedin_ad_accounts")
      .createIndex({ workspaceId: 1, accountId: 1 }, { unique: true }),
    db.collection("linkedin_ad_accounts").createIndex({ connectionId: 1 }),
    db
      .collection("linkedin_pages")
      .createIndex({ workspaceId: 1, organizationId: 1 }, { unique: true }),
    db.collection("linkedin_pages").createIndex({ connectionId: 1 }),
    db
      .collection("linkedin_audiences")
      .createIndex({ workspaceId: 1, segmentId: 1 }, { unique: true }),
    db
      .collection("linkedin_audiences")
      .createIndex({ workspaceId: 1, adAccountId: 1 }),
    db
      .collection("linkedin_oauth_states")
      .createIndex({ stateHash: 1 }, { unique: true }),
    db
      .collection("linkedin_oauth_states")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("linkedin_api_usage")
      .createIndex(
        { utcDate: 1, appKey: 1, scope: 1, connectionId: 1 },
        { unique: true }
      ),
    db
      .collection("linkedin_audit_logs")
      .createIndex({ workspaceId: 1, createdAt: -1 }),
  ]);

  globalForLinkedInIndexes.__adstudioxLinkedInIndexesReadyForDb = db.databaseName;
}

export interface LinkedInCollections {
  linkedinConnections: Collection<LinkedInConnectionDoc>;
  linkedinAdAccounts: Collection<LinkedInAdAccountDoc>;
  linkedinPages: Collection<LinkedInPageDoc>;
  linkedinAudiences: Collection<LinkedInAudienceDoc>;
  linkedinOAuthStates: Collection<LinkedInOAuthStateDoc>;
  linkedinApiUsage: Collection<LinkedInApiUsageDoc>;
  linkedinAuditLogs: Collection<LinkedInAuditLogDoc>;
}

/**
 * Returns typed MongoDB collections for LinkedIn with lazy index creation.
 */
export async function getLinkedInCollections(): Promise<LinkedInCollections> {
  // Always AdStudioX's own database, even when a customer connects their own MongoDB.
  const db = await getPlatformDb();
  await ensureLinkedInIndexes(db);
  return {
    linkedinConnections: db.collection<LinkedInConnectionDoc>("linkedin_connections"),
    linkedinAdAccounts: db.collection<LinkedInAdAccountDoc>("linkedin_ad_accounts"),
    linkedinPages: db.collection<LinkedInPageDoc>("linkedin_pages"),
    linkedinAudiences: db.collection<LinkedInAudienceDoc>("linkedin_audiences"),
    linkedinOAuthStates: db.collection<LinkedInOAuthStateDoc>("linkedin_oauth_states"),
    linkedinApiUsage: db.collection<LinkedInApiUsageDoc>("linkedin_api_usage"),
    linkedinAuditLogs: db.collection<LinkedInAuditLogDoc>("linkedin_audit_logs"),
  };
}
