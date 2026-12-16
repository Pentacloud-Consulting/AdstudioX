import {
  getLinkedInCollections,
  type LinkedInOAuthStateDoc,
} from "@/Backend/DB/linkedinModels";
import { generateRandomToken, sha256Hex } from "@/Backend/Security/crypto";
import type { LinkedInAppKey } from "./config";
import { toWorkspaceObjectId } from "./context";

export const LINKEDIN_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

/**
 * Creates a one-time OAuth state token in MongoDB bound to workspace, user, appKey, and redirectUri.
 */
export async function createLinkedInOAuthState(params: {
  workspaceId: string;
  userId: string;
  appKey: LinkedInAppKey;
  redirectUri: string;
  nextFlag?: string | null;
}): Promise<string> {
  const { linkedinOAuthStates } = await getLinkedInCollections();
  const rawState = generateRandomToken(32);
  const stateHash = sha256Hex(rawState);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + LINKEDIN_STATE_TTL_SECONDS * 1000);

  await linkedinOAuthStates.insertOne({
    stateHash,
    workspaceId: toWorkspaceObjectId(params.workspaceId),
    userId: params.userId,
    appKey: params.appKey,
    redirectUri: params.redirectUri,
    nextFlag: params.nextFlag ?? null,
    expiresAt,
    createdAt: now,
  });

  return rawState;
}

/**
 * Atomically consumes and validates a one-time LinkedIn OAuth state token.
 */
export async function consumeLinkedInOAuthState(params: {
  rawState: string;
  workspaceId: string;
  userId: string;
  appKey: LinkedInAppKey;
}): Promise<LinkedInOAuthStateDoc | null> {
  const { linkedinOAuthStates } = await getLinkedInCollections();
  const stateHash = sha256Hex(params.rawState);

  const record = await linkedinOAuthStates.findOneAndDelete({
    stateHash,
    workspaceId: toWorkspaceObjectId(params.workspaceId),
    userId: params.userId,
    appKey: params.appKey,
  });

  if (!record || record.expiresAt.getTime() < Date.now()) {
    return null;
  }

  return record;
}

export function resolvePostAdsConnectRedirect(
  nextFlag?: string | null
): string {
  if (nextFlag?.trim() === "community") {
    return "/v1/auth/linkedin/community";
  }
  return "/dashboard?tab=linkedin&linkedin=connected";
}
