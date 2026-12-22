import { ObjectId } from "mongodb";
import {
  getMetaGraphVersion,
  getPublicAppOrigin,
  InstagramLoginFlow,
} from "@/Backend/Config/env";
import {
  ConnectionStatus,
  getCollections,
  MetaAppConfigDoc,
  MetaAuthMethod,
  OAuthCandidateAccount,
  OAuthScopeTarget,
  SocialConnectionDoc,
  SocialPlatform,
} from "@/Backend/DB/models";
import { MetaApiError, metaGraphFetch } from "@/Backend/Meta/graphClient";
import {
  decryptSecret,
  encryptSecret,
  generateRandomToken,
  sha256Hex,
} from "@/Backend/Security/crypto";
import { safeLog } from "@/Backend/Security/logger";

export const UNIFIED_META_OAUTH_SCOPES = [
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_posts",
  "pages_manage_engagement",
  "pages_messaging",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_comments",
  "instagram_manage_messages",
  "business_management",
];

export const FACEBOOK_OAUTH_SCOPES = [
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_posts",
  "pages_manage_engagement",
  "pages_messaging",
  "business_management",
];

export const INSTAGRAM_FB_LOGIN_SCOPES = [
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_comments",
  "instagram_manage_messages",
  "business_management",
];

export const INSTAGRAM_DIRECT_LOGIN_SCOPES = [
  "instagram_business_basic",
  "instagram_business_content_publish",
];

export const META_ADS_OAUTH_SCOPES = [
  ...UNIFIED_META_OAUTH_SCOPES,
  "ads_read",
  "ads_management",
  "leads_retrieval",
];

export interface SanitizedSocialConnection {
  id: string;
  platform: SocialPlatform;
  authMethod: MetaAuthMethod;
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  grantedScopes: string[];
  status: ConnectionStatus;
  lastError?: string | null;
  tokenExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMetaStatus {
  databaseConfigured: boolean;
  graphVersion: string;
  appConfigured: boolean;
  maskedAppId: string | null;
  fbLoginConfigId: string | null;
  igLoginFlow: InstagramLoginFlow;
  hasIgAppConfig: boolean;
  maskedIgAppId: string | null;
  redirectUris: {
    meta: string;
    facebook: string;
    instagram: string;
  };
  metaConnected: boolean;
  metaAccount: {
    metaUserId: string;
    metaUserName: string;
    metaPictureUrl?: string;
    grantedScopes: string[];
    hasAdsToken?: boolean;
    status: ConnectionStatus;
    lastError?: string | null;
    tokenExpiresAt?: string | null;
    updatedAt: string;
  } | null;
  facebookCount: number;
  instagramCount: number;
}

function maskAppId(appId: string | undefined | null): string | null {
  if (!appId) return null;
  if (appId.length <= 6) return appId;
  return `${appId.slice(0, 4)}••••${appId.slice(-4)}`;
}

export function sanitizeSocialConnection(
  doc: SocialConnectionDoc
): SanitizedSocialConnection {
  return {
    id: doc._id!.toHexString(),
    platform: doc.platform,
    authMethod: doc.authMethod,
    externalAccountId: doc.externalAccountId,
    accountName: doc.accountName,
    username: doc.username,
    category: doc.category,
    pictureUrl: doc.pictureUrl,
    linkedPageId: doc.linkedPageId,
    linkedPageName: doc.linkedPageName,
    grantedScopes: doc.grantedScopes || [],
    status: doc.status,
    lastError: doc.lastError || null,
    tokenExpiresAt: doc.tokenExpiresAt ? doc.tokenExpiresAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function buildWorkspaceRedirectUris(requestOrigin?: string): {
  meta: string;
  facebook: string;
  instagram: string;
} {
  const origin = getPublicAppOrigin(requestOrigin);
  return {
    meta: `${origin}/api/integrations/meta/callback`,
    facebook: `${origin}/api/integrations/meta/facebook/callback`,
    instagram: `${origin}/api/integrations/meta/instagram/callback`,
  };
}

export async function saveWorkspaceMetaAppConfig(params: {
  workspaceId: string;
  userId: string;
  appId: string;
  appSecret?: string;
  fbLoginConfigId?: string;
  igLoginFlow?: InstagramLoginFlow;
  igAppId?: string;
  igAppSecret?: string;
}): Promise<{
  maskedAppId: string;
  fbLoginConfigId: string | null;
  igLoginFlow: InstagramLoginFlow;
}> {
  const { metaAppConfigs } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const existing = await metaAppConfigs.findOne({ workspaceId: wsId });

  const appId = params.appId.trim() || existing?.appId || "";
  if (!appId || !/^\d{5,30}$/.test(appId)) {
    throw new Error("Please enter a valid numeric Meta App ID.");
  }

  const fbLoginConfigId = params.fbLoginConfigId?.trim() || null;
  if (fbLoginConfigId && !/^\d{5,30}$/.test(fbLoginConfigId)) {
    throw new Error(
      "Facebook Login Configuration ID (config_id) must be numeric."
    );
  }

  const trimmedSecret = params.appSecret?.trim() || "";
  if (!existing && !trimmedSecret) {
    throw new Error("Meta App Secret is required for initial Meta setup.");
  }

  const encryptedAppSecret = trimmedSecret
    ? encryptSecret(trimmedSecret)
    : existing!.encryptedAppSecret;

  const igLoginFlow: InstagramLoginFlow =
    params.igLoginFlow === "instagram_login" ||
    params.igLoginFlow === "unified_login"
      ? params.igLoginFlow
      : "facebook_login";

  const trimmedIgAppId = params.igAppId?.trim() || existing?.igAppId || null;
  const trimmedIgSecret = params.igAppSecret?.trim() || "";
  const encryptedIgAppSecret = trimmedIgSecret
    ? encryptSecret(trimmedIgSecret)
    : existing?.encryptedIgAppSecret || null;

  const now = new Date();
  await metaAppConfigs.updateOne(
    { workspaceId: wsId },
    {
      $set: {
        configuredByUserId: new ObjectId(params.userId),
        appId,
        encryptedAppSecret,
        fbLoginConfigId:
          params.fbLoginConfigId !== undefined
            ? fbLoginConfigId
            : existing?.fbLoginConfigId || null,
        igLoginFlow,
        igAppId: trimmedIgAppId,
        encryptedIgAppSecret,
        updatedAt: now,
      },
      $setOnInsert: {
        workspaceId: wsId,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return {
    maskedAppId: maskAppId(appId) || appId,
    fbLoginConfigId:
      params.fbLoginConfigId !== undefined
        ? fbLoginConfigId
        : existing?.fbLoginConfigId || null,
    igLoginFlow,
  };
}

export async function saveWorkspaceMetaAdsToken(params: {
  workspaceId: string;
  adsToken: string;
}): Promise<{ adsGrantedScopes: string[]; adAccountsCount: number }> {
  const token = params.adsToken.trim();
  if (!token || token.length < 20) {
    throw new Error("Please paste a valid Meta Marketing / System User token.");
  }

  const { metaConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const existing = await metaConnections.findOne({
    workspaceId: wsId,
    status: "connected",
  });
  if (!existing) {
    throw new Error(
      "Connect your primary Meta account first before attaching a Marketing API token."
    );
  }

  let scopes: string[] = [];
  try {
    const permRes = await metaGraphFetch<PermissionsResponse>(
      "/me/permissions",
      {
        host: "facebook",
        method: "GET",
        accessToken: token,
      }
    );
    scopes = (permRes.data || [])
      .filter((p) => p.status === "granted")
      .map((p) => p.permission);
  } catch {
    throw new Error(
      "Meta rejected this access token when verifying permissions. Generate a fresh token in Graph API Explorer or Business Settings."
    );
  }

  let adAccountsCount = 0;
  try {
    const accRes = await metaGraphFetch<{ data?: Array<{ id?: string }> }>(
      "/me/adaccounts",
      {
        host: "facebook",
        method: "GET",
        query: { fields: "id", limit: 25 },
        accessToken: token,
      }
    );
    adAccountsCount = Array.isArray(accRes.data) ? accRes.data.length : 0;
  } catch {
    if (!scopes.includes("ads_read") && !scopes.includes("ads_management")) {
      throw new Error(
        "This token does not have ads_read or ads_management permission granted."
      );
    }
  }

  await metaConnections.updateOne(
    { _id: existing._id },
    {
      $set: {
        encryptedAdsToken: encryptSecret(token),
        adsGrantedScopes: scopes,
        updatedAt: new Date(),
      },
    }
  );

  return { adsGrantedScopes: scopes, adAccountsCount };
}

export async function clearWorkspaceMetaAdsToken(
  workspaceId: string
): Promise<void> {
  const { metaConnections } = await getCollections();
  await metaConnections.updateOne(
    { workspaceId: new ObjectId(workspaceId) },
    {
      $unset: { encryptedAdsToken: "", adsGrantedScopes: "" },
      $set: { updatedAt: new Date() },
    }
  );
}

export async function deleteWorkspaceMetaAppConfig(
  workspaceId: string
): Promise<void> {
  const { metaAppConfigs } = await getCollections();
  await metaAppConfigs.deleteOne({ workspaceId: new ObjectId(workspaceId) });
}

async function requireWorkspaceMetaAppConfig(
  workspaceId: string
): Promise<MetaAppConfigDoc & { decryptedAppSecret: string }> {
  const { metaAppConfigs } = await getCollections();
  const cfg = await metaAppConfigs.findOne({
    workspaceId: new ObjectId(workspaceId),
  });
  if (!cfg) {
    throw new Error(
      "Meta App setup is not configured for this workspace yet. Enter your Meta App ID and App Secret under Social Integrations -> Meta."
    );
  }
  let decryptedAppSecret: string;
  try {
    decryptedAppSecret = decryptSecret(cfg.encryptedAppSecret);
  } catch {
    throw new Error(
      "Saved Meta App Secret could not be decrypted (the encryption key changed). Click 'App Settings', re-enter your Meta App Secret, and click 'Save & Continue'."
    );
  }
  return {
    ...cfg,
    decryptedAppSecret,
  };
}

export async function getWorkspaceMetaStatus(
  workspaceId: string,
  requestOrigin?: string
): Promise<WorkspaceMetaStatus> {
  const { metaAppConfigs, metaConnections, socialConnections } =
    await getCollections();
  const wsId = new ObjectId(workspaceId);

  const [appCfg, metaConn, fbCount, igCount] = await Promise.all([
    metaAppConfigs.findOne({ workspaceId: wsId }),
    metaConnections.findOne({ workspaceId: wsId }),
    socialConnections.countDocuments({
      workspaceId: wsId,
      platform: "facebook",
      status: { $ne: "disconnected" },
    }),
    socialConnections.countDocuments({
      workspaceId: wsId,
      platform: "instagram",
      status: { $ne: "disconnected" },
    }),
  ]);

  const metaConnected = Boolean(
    metaConn && metaConn.status === "connected" && metaConn.encryptedUserToken
  );

  return {
    databaseConfigured: true,
    graphVersion: getMetaGraphVersion(),
    appConfigured: Boolean(appCfg),
    maskedAppId: maskAppId(appCfg?.appId),
    fbLoginConfigId: appCfg?.fbLoginConfigId || null,
    igLoginFlow: appCfg?.igLoginFlow || "facebook_login",
    hasIgAppConfig: Boolean(appCfg?.igAppId && appCfg?.encryptedIgAppSecret),
    maskedIgAppId: maskAppId(appCfg?.igAppId),
    redirectUris: buildWorkspaceRedirectUris(requestOrigin),
    metaConnected,
    metaAccount: metaConn
      ? {
          metaUserId: metaConn.metaUserId,
          metaUserName: metaConn.metaUserName,
          metaPictureUrl: metaConn.metaPictureUrl,
          grantedScopes: Array.from(
            new Set([
              ...(metaConn.grantedScopes || []),
              ...(metaConn.adsGrantedScopes || []),
            ])
          ),
          hasAdsToken: Boolean(metaConn.encryptedAdsToken),
          status: metaConn.status,
          lastError: metaConn.lastError || null,
          tokenExpiresAt: metaConn.tokenExpiresAt
            ? metaConn.tokenExpiresAt.toISOString()
            : null,
          updatedAt: metaConn.updatedAt.toISOString(),
        }
      : null,
    facebookCount: fbCount,
    instagramCount: igCount,
  };
}

export async function createOAuthAuthorizationUrl(params: {
  userId: string;
  workspaceId: string;
  platform: OAuthScopeTarget;
  requestOrigin?: string;
  forceReauth?: boolean;
  includeAdsScopes?: boolean;
}): Promise<{ authorizationUrl: string; authMethod: MetaAuthMethod }> {
  const cfg = await requireWorkspaceMetaAppConfig(params.workspaceId);
  const graphVersion = getMetaGraphVersion();
  const redirectUris = buildWorkspaceRedirectUris(params.requestOrigin);
  const { oauthStates } = await getCollections();
  const rawState = generateRandomToken(32);
  const stateHash = sha256Hex(rawState);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

  if (params.platform === "meta") {
    const redirectUri = redirectUris.meta;
    await oauthStates.insertOne({
      stateHash,
      userId: new ObjectId(params.userId),
      workspaceId: new ObjectId(params.workspaceId),
      platform: "meta",
      authMethod: "facebook_login",
      redirectUri,
      expiresAt,
      createdAt: now,
    });

    const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
    url.searchParams.set("client_id", cfg.appId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", rawState);
    url.searchParams.set("response_type", "code");
    if (cfg.fbLoginConfigId && !params.includeAdsScopes) {
      // Facebook Login for Business uses config_id instead of raw scope strings
      url.searchParams.set("config_id", cfg.fbLoginConfigId);
      url.searchParams.set("override_default_response_type", "true");
      if (params.forceReauth) {
        url.searchParams.set("auth_type", "reauthenticate");
      }
    } else {
      const scopeList = params.includeAdsScopes
        ? META_ADS_OAUTH_SCOPES
        : UNIFIED_META_OAUTH_SCOPES;
      url.searchParams.set("scope", scopeList.join(","));
      url.searchParams.set(
        "auth_type",
        params.forceReauth ? "reauthenticate" : "rerequest"
      );
    }
    return { authorizationUrl: url.toString(), authMethod: "facebook_login" };
  }

  if (params.platform === "facebook") {
    const redirectUri = redirectUris.facebook;
    await oauthStates.insertOne({
      stateHash,
      userId: new ObjectId(params.userId),
      workspaceId: new ObjectId(params.workspaceId),
      platform: "facebook",
      authMethod: "facebook_login",
      redirectUri,
      expiresAt,
      createdAt: now,
    });

    const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
    url.searchParams.set("client_id", cfg.appId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", rawState);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", FACEBOOK_OAUTH_SCOPES.join(","));
    url.searchParams.set("auth_type", "rerequest");
    return { authorizationUrl: url.toString(), authMethod: "facebook_login" };
  }

  // Instagram-specific OAuth
  const redirectUri = redirectUris.instagram;
  if (cfg.igLoginFlow === "instagram_login") {
    const igAppId = cfg.igAppId || cfg.appId;
    await oauthStates.insertOne({
      stateHash,
      userId: new ObjectId(params.userId),
      workspaceId: new ObjectId(params.workspaceId),
      platform: "instagram",
      authMethod: "instagram_login",
      redirectUri,
      expiresAt,
      createdAt: now,
    });

    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.searchParams.set("client_id", igAppId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", INSTAGRAM_DIRECT_LOGIN_SCOPES.join(","));
    url.searchParams.set("state", rawState);
    url.searchParams.set("enable_fb_login", "0");
    url.searchParams.set("force_authentication", "1");
    return { authorizationUrl: url.toString(), authMethod: "instagram_login" };
  }

  const authMethod: MetaAuthMethod =
    cfg.igLoginFlow === "unified_login" ? "unified_login" : "facebook_login";
  await oauthStates.insertOne({
    stateHash,
    userId: new ObjectId(params.userId),
    workspaceId: new ObjectId(params.workspaceId),
    platform: "instagram",
    authMethod,
    redirectUri,
    expiresAt,
    createdAt: now,
  });

  const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
  url.searchParams.set("client_id", cfg.appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", rawState);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_FB_LOGIN_SCOPES.join(","));
  url.searchParams.set("auth_type", "rerequest");
  return { authorizationUrl: url.toString(), authMethod };
}

export async function consumeOAuthState(params: {
  rawState: string;
  userId: string;
  workspaceId: string;
  platform: OAuthScopeTarget;
}) {
  const { oauthStates } = await getCollections();
  const stateHash = sha256Hex(params.rawState);
  const record = await oauthStates.findOneAndDelete({
    stateHash,
    platform: params.platform,
    userId: new ObjectId(params.userId),
    workspaceId: new ObjectId(params.workspaceId),
  });

  if (!record || record.expiresAt.getTime() < Date.now()) {
    throw new Error("Invalid or expired OAuth state parameter.");
  }

  return record;
}

interface FacebookTokenResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

interface FacebookMeResponse {
  id: string;
  name: string;
  picture?: { data?: { url?: string } };
}

interface FacebookPageItem {
  id: string;
  name: string;
  category?: string;
  tasks?: string[];
  access_token?: string;
  picture?: { data?: { url?: string } };
  instagram_business_account?: {
    id: string;
    username?: string;
    name?: string;
    profile_picture_url?: string;
  };
  connected_instagram_account?: {
    id: string;
    username?: string;
    name?: string;
    profile_picture_url?: string;
  };
}

interface DebugTokenResponse {
  data?: {
    type?: string;
    granular_scopes?: Array<{
      scope: string;
      target_ids?: string[];
    }>;
  };
}

interface AssignedInstagramResponse {
  data?: Array<{
    id: string;
    username?: string;
    name?: string;
    profile_picture_url?: string;
  }>;
}

interface FacebookAccountsResponse {
  data: FacebookPageItem[];
  paging?: { next?: string };
}

interface PermissionsResponse {
  data: Array<{ permission: string; status: string }>;
}

async function exchangeFacebookCodeForLongLivedToken(params: {
  code: string;
  redirectUri: string;
  appId: string;
  appSecret: string;
}): Promise<{ accessToken: string; expiresAt: Date | null; scopes: string[] }> {
  const shortLived = await metaGraphFetch<FacebookTokenResponse>(
    "/oauth/access_token",
    {
      host: "facebook",
      method: "GET",
      query: {
        client_id: params.appId,
        redirect_uri: params.redirectUri,
        client_secret: params.appSecret,
        code: params.code,
      },
    }
  );

  if (!shortLived.access_token) {
    throw new Error("Meta did not return an authorization access token.");
  }

  let longLivedToken = shortLived.access_token;
  let expiresIn = shortLived.expires_in;

  try {
    const exchanged = await metaGraphFetch<FacebookTokenResponse>(
      "/oauth/access_token",
      {
        host: "facebook",
        method: "GET",
        query: {
          grant_type: "fb_exchange_token",
          client_id: params.appId,
          client_secret: params.appSecret,
          fb_exchange_token: shortLived.access_token,
        },
      }
    );
    if (exchanged.access_token) {
      longLivedToken = exchanged.access_token;
      expiresIn = exchanged.expires_in ?? expiresIn;
    }
  } catch (err) {
    safeLog("warn", "meta.oauth.long_lived_exchange_fallback", {
      reason: err instanceof Error ? err.message : "unknown",
    });
  }

  let scopes: string[] = [];
  try {
    const permRes = await metaGraphFetch<PermissionsResponse>(
      "/me/permissions",
      {
        host: "facebook",
        method: "GET",
        accessToken: longLivedToken,
      }
    );
    scopes = (permRes.data || [])
      .filter((p) => p.status === "granted")
      .map((p) => p.permission);
  } catch {
    scopes = [];
  }

  const expiresAt =
    typeof expiresIn === "number" && expiresIn > 0
      ? new Date(Date.now() + expiresIn * 1000)
      : null;

  return { accessToken: longLivedToken, expiresAt, scopes };
}

async function fetchAllAuthorizedFacebookPages(
  userAccessToken: string,
  includeInstagram: boolean
): Promise<FacebookPageItem[]> {
  const fields = includeInstagram
    ? "id,name,category,tasks,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url},connected_instagram_account{id,username,name,profile_picture_url}"
    : "id,name,category,tasks,access_token,picture{url}";

  const pages: FacebookPageItem[] = [];
  let nextUrl: string | null = null;
  let pageCount = 0;

  do {
    const res: FacebookAccountsResponse = nextUrl
      ? await metaGraphFetch<FacebookAccountsResponse>(nextUrl, {
          host: "facebook",
          method: "GET",
        })
      : await metaGraphFetch<FacebookAccountsResponse>("/me/accounts", {
          host: "facebook",
          method: "GET",
          query: { fields, limit: 100 },
          accessToken: userAccessToken,
        });

    if (Array.isArray(res.data)) {
      pages.push(...res.data);
    }
    nextUrl = res.paging?.next || null;
    pageCount += 1;
  } while (nextUrl && pageCount < 10);

  return pages;
}

interface InternalDiscoveredPage {
  externalAccountId: string;
  accountName: string;
  category?: string;
  pictureUrl?: string;
  tasks?: string[];
  accessToken: string;
}

interface InternalDiscoveredIg {
  externalAccountId: string;
  accountName: string;
  username?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  accessToken: string;
}

async function fetchDebugTokenTargetIds(
  workspaceId: string,
  userAccessToken: string
): Promise<{ pageIds: string[]; igIds: string[] }> {
  try {
    const cfg = await requireWorkspaceMetaAppConfig(workspaceId);
    const appToken = `${cfg.appId}|${cfg.decryptedAppSecret}`;
    const dbg = await metaGraphFetch<DebugTokenResponse>("/debug_token", {
      host: "facebook",
      method: "GET",
      query: { input_token: userAccessToken },
      accessToken: appToken,
    });
    const scopes = dbg.data?.granular_scopes || [];
    const pageIds = new Set<string>();
    const igIds = new Set<string>();

    for (const s of scopes) {
      for (const tid of s.target_ids || []) {
        if (s.scope.startsWith("pages_")) pageIds.add(tid);
        if (s.scope.startsWith("instagram_")) igIds.add(tid);
      }
    }
    return {
      pageIds: Array.from(pageIds),
      igIds: Array.from(igIds),
    };
  } catch {
    return { pageIds: [], igIds: [] };
  }
}

async function resolveAllWorkspaceFacebookPages(
  workspaceId: string,
  userAccessToken: string
): Promise<InternalDiscoveredPage[]> {
  const byId = new Map<string, InternalDiscoveredPage>();

  const pages = await fetchAllAuthorizedFacebookPages(userAccessToken, false);
  for (const p of pages) {
    if (!p.id || !p.access_token) continue;
    byId.set(p.id, {
      externalAccountId: p.id,
      accountName: p.name,
      category: p.category,
      pictureUrl: p.picture?.data?.url,
      tasks: p.tasks || [],
      accessToken: p.access_token,
    });
  }

  // BISU System User fallback: /me/assigned_pages
  if (byId.size === 0) {
    try {
      const assigned = await metaGraphFetch<FacebookAccountsResponse>(
        "/me/assigned_pages",
        {
          host: "facebook",
          method: "GET",
          query: {
            fields: "id,name,category,access_token,picture{url}",
            limit: 100,
          },
          accessToken: userAccessToken,
        }
      );
      for (const p of assigned.data || []) {
        if (!p.id || byId.has(p.id)) continue;
        byId.set(p.id, {
          externalAccountId: p.id,
          accountName: p.name,
          category: p.category,
          pictureUrl: p.picture?.data?.url,
          tasks: p.tasks || [],
          accessToken: p.access_token || userAccessToken,
        });
      }
    } catch {
      // Endpoint only applies to BISU tokens
    }
  }

  // Granular scopes target_ids fallback
  if (byId.size === 0) {
    const { pageIds } = await fetchDebugTokenTargetIds(
      workspaceId,
      userAccessToken
    );
    for (const pid of pageIds) {
      if (byId.has(pid)) continue;
      try {
        const page = await metaGraphFetch<FacebookPageItem>(`/${pid}`, {
          host: "facebook",
          method: "GET",
          query: { fields: "id,name,category,access_token,picture{url}" },
          accessToken: userAccessToken,
        });
        if (page.id) {
          byId.set(page.id, {
            externalAccountId: page.id,
            accountName: page.name || `Page ${page.id}`,
            category: page.category,
            pictureUrl: page.picture?.data?.url,
            accessToken: page.access_token || userAccessToken,
          });
        }
      } catch {
        // Ignore inaccessible target ID
      }
    }
  }

  return Array.from(byId.values());
}

async function resolveAllWorkspaceInstagramAccounts(
  workspaceId: string,
  userAccessToken: string
): Promise<InternalDiscoveredIg[]> {
  const byId = new Map<string, InternalDiscoveredIg>();

  // 1. Page-linked IG accounts via /me/accounts
  const pages = await fetchAllAuthorizedFacebookPages(userAccessToken, true);
  for (const p of pages) {
    const ig = p.instagram_business_account || p.connected_instagram_account;
    if (!ig?.id || byId.has(ig.id)) continue;
    byId.set(ig.id, {
      externalAccountId: ig.id,
      accountName: ig.name || ig.username || p.name,
      username: ig.username,
      pictureUrl: ig.profile_picture_url || p.picture?.data?.url,
      linkedPageId: p.id,
      linkedPageName: p.name,
      accessToken: p.access_token || userAccessToken,
    });
  }

  // 2. BISU System User direct assigned IG accounts: /me/assigned_instagram_accounts
  try {
    const assigned = await metaGraphFetch<AssignedInstagramResponse>(
      "/me/assigned_instagram_accounts",
      {
        host: "facebook",
        method: "GET",
        query: {
          fields: "id,username,name,profile_picture_url",
          limit: 100,
        },
        accessToken: userAccessToken,
      }
    );
    for (const ig of assigned.data || []) {
      if (!ig.id || byId.has(ig.id)) continue;
      byId.set(ig.id, {
        externalAccountId: ig.id,
        accountName: ig.name || ig.username || `Instagram ${ig.id}`,
        username: ig.username,
        pictureUrl: ig.profile_picture_url,
        accessToken: userAccessToken,
      });
    }
  } catch {
    // Only applicable on System User tokens
  }

  // 3. Fallback: inspect debug_token granular_scopes target_ids for IG accounts
  const { igIds, pageIds } = await fetchDebugTokenTargetIds(
    workspaceId,
    userAccessToken
  );

  for (const pid of pageIds) {
    try {
      const page = await metaGraphFetch<FacebookPageItem>(`/${pid}`, {
        host: "facebook",
        method: "GET",
        query: {
          fields:
            "id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url},connected_instagram_account{id,username,name,profile_picture_url}",
        },
        accessToken: userAccessToken,
      });
      const ig =
        page.instagram_business_account || page.connected_instagram_account;
      if (ig?.id && !byId.has(ig.id)) {
        byId.set(ig.id, {
          externalAccountId: ig.id,
          accountName: ig.name || ig.username || page.name,
          username: ig.username,
          pictureUrl: ig.profile_picture_url || page.picture?.data?.url,
          linkedPageId: page.id,
          linkedPageName: page.name,
          accessToken: page.access_token || userAccessToken,
        });
      }
    } catch {
      // Ignore
    }
  }

  for (const igId of igIds) {
    if (byId.has(igId)) continue;
    try {
      const ig = await metaGraphFetch<{
        id?: string;
        username?: string;
        name?: string;
        profile_picture_url?: string;
      }>(`/${igId}`, {
        host: "facebook",
        method: "GET",
        query: { fields: "id,username,name,profile_picture_url" },
        accessToken: userAccessToken,
      });
      if (ig.id) {
        byId.set(ig.id, {
          externalAccountId: ig.id,
          accountName: ig.name || ig.username || `Instagram ${ig.id}`,
          username: ig.username,
          pictureUrl: ig.profile_picture_url,
          accessToken: userAccessToken,
        });
      }
    } catch {
      // Ignore
    }
  }

  return Array.from(byId.values());
}

async function upsertWorkspaceSocialConnections(params: {
  workspaceId: ObjectId;
  userId: ObjectId;
  platform: SocialPlatform;
  encryptedUserToken: ReturnType<typeof encryptSecret>;
  tokenExpiresAt: Date | null;
  grantedScopes: string[];
  pages?: InternalDiscoveredPage[];
  igAccounts?: InternalDiscoveredIg[];
}): Promise<SanitizedSocialConnection[]> {
  const { socialConnections } = await getCollections();
  const now = new Date();
  const saved: SanitizedSocialConnection[] = [];

  if (params.platform === "facebook") {
    for (const p of params.pages || []) {
      await socialConnections.updateOne(
        {
          workspaceId: params.workspaceId,
          platform: "facebook",
          externalAccountId: p.externalAccountId,
        },
        {
          $set: {
            connectedByUserId: params.userId,
            authMethod: "facebook_login",
            accountName: p.accountName,
            category: p.category,
            pictureUrl: p.pictureUrl,
            encryptedUserToken: params.encryptedUserToken,
            encryptedAccessToken: encryptSecret(p.accessToken),
            tokenExpiresAt: params.tokenExpiresAt,
            grantedScopes:
              params.grantedScopes.length > 0
                ? params.grantedScopes
                : FACEBOOK_OAUTH_SCOPES,
            status: "connected",
            lastError: null,
            lastVerifiedAt: now,
            updatedAt: now,
          },
          $setOnInsert: {
            workspaceId: params.workspaceId,
            platform: "facebook",
            externalAccountId: p.externalAccountId,
            createdAt: now,
          },
        },
        { upsert: true }
      );
      const updated = await socialConnections.findOne({
        workspaceId: params.workspaceId,
        platform: "facebook",
        externalAccountId: p.externalAccountId,
      });
      if (updated) saved.push(sanitizeSocialConnection(updated));
    }
    return saved;
  }

  for (const ig of params.igAccounts || []) {
    await socialConnections.updateOne(
      {
        workspaceId: params.workspaceId,
        platform: "instagram",
        externalAccountId: ig.externalAccountId,
      },
      {
        $set: {
          connectedByUserId: params.userId,
          authMethod: "facebook_login",
          accountName: ig.accountName,
          username: ig.username,
          category: "Instagram Business Account",
          pictureUrl: ig.pictureUrl,
          linkedPageId: ig.linkedPageId,
          linkedPageName: ig.linkedPageName,
          encryptedUserToken: params.encryptedUserToken,
          encryptedAccessToken: encryptSecret(ig.accessToken),
          tokenExpiresAt: params.tokenExpiresAt,
          grantedScopes:
            params.grantedScopes.length > 0
              ? params.grantedScopes
              : INSTAGRAM_FB_LOGIN_SCOPES,
          status: "connected",
          lastError: null,
          lastVerifiedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          workspaceId: params.workspaceId,
          platform: "instagram",
          externalAccountId: ig.externalAccountId,
          createdAt: now,
        },
      },
      { upsert: true }
    );
    const updated = await socialConnections.findOne({
      workspaceId: params.workspaceId,
      platform: "instagram",
      externalAccountId: ig.externalAccountId,
    });
    if (updated) saved.push(sanitizeSocialConnection(updated));
  }

  return saved;
}

/**
 * Completes the unified Meta OAuth callback, storing the user's encrypted long-lived
 * Meta user token per workspace and automatically syncing all Facebook Pages and
 * Instagram Business accounts authorized during the OAuth consent flow.
 */
export async function handleUnifiedMetaOAuthCallback(params: {
  code: string;
  rawState: string;
  userId: string;
  workspaceId: string;
  requestOrigin?: string;
}): Promise<{
  metaUserName: string;
  connectedFacebookCount: number;
  connectedInstagramCount: number;
}> {
  const cfg = await requireWorkspaceMetaAppConfig(params.workspaceId);
  const stateDoc = await consumeOAuthState({
    rawState: params.rawState,
    userId: params.userId,
    workspaceId: params.workspaceId,
    platform: "meta",
  });

  const { accessToken, expiresAt, scopes } =
    await exchangeFacebookCodeForLongLivedToken({
      code: params.code,
      redirectUri: stateDoc.redirectUri,
      appId: cfg.appId,
      appSecret: cfg.decryptedAppSecret,
    });

  const me = await metaGraphFetch<FacebookMeResponse>("/me", {
    host: "facebook",
    method: "GET",
    query: { fields: "id,name,picture{url}" },
    accessToken,
  });

  const { metaConnections, socialConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const usrId = new ObjectId(params.userId);
  const now = new Date();
  const previousMetaConn = await metaConnections.findOne({ workspaceId: wsId });
  const encryptedUserToken = encryptSecret(accessToken);

  if (
    previousMetaConn?.metaUserId &&
    previousMetaConn.metaUserId !== me.id
  ) {
    // Switching Meta accounts without first clicking Disconnect clears old user assets.
    await socialConnections.deleteMany({ workspaceId: wsId });
  }

  await metaConnections.updateOne(
    { workspaceId: wsId },
    {
      $set: {
        connectedByUserId: usrId,
        metaUserId: me.id,
        metaUserName: me.name || "Meta Account",
        metaPictureUrl: me.picture?.data?.url,
        encryptedUserToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: scopes,
        status: "connected",
        lastError: null,
        lastVerifiedAt: now,
        updatedAt: now,
      },
      $setOnInsert: {
        workspaceId: wsId,
        createdAt: now,
      },
    },
    { upsert: true }
  );

  let connectedFacebookCount = 0;
  let connectedInstagramCount = 0;

  try {
    const pages = await resolveAllWorkspaceFacebookPages(
      params.workspaceId,
      accessToken
    );
    if (pages.length > 0) {
      const savedPages = await upsertWorkspaceSocialConnections({
        workspaceId: wsId,
        userId: usrId,
        platform: "facebook",
        encryptedUserToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: scopes,
        pages,
      });
      connectedFacebookCount = savedPages.length;
    }
  } catch (err) {
    safeLog("warn", "Auto-syncing Facebook Pages after Meta OAuth failed", {
      workspaceId: params.workspaceId,
      message: err instanceof Error ? err.message : "Unknown error",
    });
  }

  try {
    const igAccounts = await resolveAllWorkspaceInstagramAccounts(
      params.workspaceId,
      accessToken
    );
    if (igAccounts.length > 0) {
      const savedIg = await upsertWorkspaceSocialConnections({
        workspaceId: wsId,
        userId: usrId,
        platform: "instagram",
        encryptedUserToken,
        tokenExpiresAt: expiresAt,
        grantedScopes: scopes,
        igAccounts,
      });
      connectedInstagramCount = savedIg.length;
    }
  } catch (err) {
    safeLog(
      "warn",
      "Auto-syncing Instagram Business accounts after Meta OAuth failed",
      {
        workspaceId: params.workspaceId,
        message: err instanceof Error ? err.message : "Unknown error",
      }
    );
  }

  return {
    metaUserName: me.name || "Meta Account",
    connectedFacebookCount,
    connectedInstagramCount,
  };
}

export interface DiscoveredAccountItem {
  externalAccountId: string;
  accountName: string;
  username?: string;
  category?: string;
  pictureUrl?: string;
  linkedPageId?: string;
  linkedPageName?: string;
  tasks?: string[];
  connected: boolean;
}

/**
 * Discovers Facebook Pages or linked Instagram Business Accounts from the workspace's
 * connected Meta user token without exposing any tokens to the frontend.
 */
export async function discoverWorkspaceMetaAccounts(params: {
  workspaceId: string;
  platform: SocialPlatform;
}): Promise<DiscoveredAccountItem[]> {
  const { metaConnections, socialConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);

  const metaConn = await metaConnections.findOne({ workspaceId: wsId });
  if (!metaConn || metaConn.status !== "connected") {
    throw new Error(
      "Meta account is not connected for this workspace. Connect Meta first."
    );
  }

  const userToken = decryptSecret(metaConn.encryptedUserToken);

  const existing = await socialConnections
    .find({
      workspaceId: wsId,
      platform: params.platform,
      status: { $ne: "disconnected" },
    })
    .toArray();
  const connectedIds = new Set(existing.map((e) => e.externalAccountId));

  try {
    if (params.platform === "facebook") {
      const pages = await resolveAllWorkspaceFacebookPages(
        params.workspaceId,
        userToken
      );
      return pages.map((p) => ({
        externalAccountId: p.externalAccountId,
        accountName: p.accountName,
        category: p.category,
        pictureUrl: p.pictureUrl,
        tasks: p.tasks || [],
        connected: connectedIds.has(p.externalAccountId),
      }));
    }

    const igAccounts = await resolveAllWorkspaceInstagramAccounts(
      params.workspaceId,
      userToken
    );
    return igAccounts.map((ig) => ({
      externalAccountId: ig.externalAccountId,
      accountName: ig.accountName,
      username: ig.username,
      category: "Instagram Business Account",
      pictureUrl: ig.pictureUrl,
      linkedPageId: ig.linkedPageId,
      linkedPageName: ig.linkedPageName,
      connected: connectedIds.has(ig.externalAccountId),
    }));
  } catch (err) {
    if (
      err instanceof MetaApiError &&
      (err.isAuthError || err.isPermissionError)
    ) {
      await metaConnections.updateOne(
        { _id: metaConn._id },
        {
          $set: {
            status: err.isAuthError ? "expired" : "revoked",
            lastError: err.message,
            updatedAt: new Date(),
          },
        }
      );
    }
    throw err;
  }
}

/**
 * Connects selected Facebook Pages or Instagram Business Accounts using the workspace's
 * connected Meta user token.
 */
export async function connectSelectedWorkspaceAccounts(params: {
  workspaceId: string;
  userId: string;
  platform: SocialPlatform;
  selectedAccountIds: string[];
}): Promise<SanitizedSocialConnection[]> {
  if (params.selectedAccountIds.length === 0) {
    throw new Error("Select at least one account to connect.");
  }

  const { metaConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const usrId = new ObjectId(params.userId);

  const metaConn = await metaConnections.findOne({ workspaceId: wsId });
  if (!metaConn || metaConn.status !== "connected") {
    throw new Error("Meta account must be connected before selecting accounts.");
  }

  const userToken = decryptSecret(metaConn.encryptedUserToken);
  const selectedSet = new Set(params.selectedAccountIds);
  const scopes = metaConn.grantedScopes || [];

  if (params.platform === "facebook") {
    const pages = await resolveAllWorkspaceFacebookPages(
      params.workspaceId,
      userToken
    );
    const chosenPages = pages.filter((p) =>
      selectedSet.has(p.externalAccountId)
    );
    if (chosenPages.length === 0) {
      throw new Error("None of the selected Facebook Pages were authorized.");
    }

    return upsertWorkspaceSocialConnections({
      workspaceId: wsId,
      userId: usrId,
      platform: "facebook",
      encryptedUserToken: metaConn.encryptedUserToken,
      tokenExpiresAt: metaConn.tokenExpiresAt || null,
      grantedScopes: scopes,
      pages: chosenPages,
    });
  }

  const igAccounts = await resolveAllWorkspaceInstagramAccounts(
    params.workspaceId,
    userToken
  );
  const chosenIgAccounts = igAccounts.filter((ig) =>
    selectedSet.has(ig.externalAccountId)
  );

  if (chosenIgAccounts.length === 0) {
    throw new Error(
      "None of the selected Instagram Business accounts were found or authorized."
    );
  }

  return upsertWorkspaceSocialConnections({
    workspaceId: wsId,
    userId: usrId,
    platform: "instagram",
    encryptedUserToken: metaConn.encryptedUserToken,
    tokenExpiresAt: metaConn.tokenExpiresAt || null,
    grantedScopes: scopes,
    igAccounts: chosenIgAccounts,
  });
}

/**
 * Completely disconnects the workspace's Meta integration, revokes the user OAuth
 * grant on Meta best-effort via DELETE /me/permissions, deletes all connected
 * Facebook Pages and Instagram accounts & tokens for that workspace, clears
 * stale draft selection IDs, and removes workspace Meta App credentials so the
 * workspace returns to a fresh initial setup state (unless resetAppConfig=false).
 */
export async function disconnectWorkspaceMetaIntegration(
  workspaceId: string,
  options?: { resetAppConfig?: boolean }
): Promise<{ revokedOnMeta: boolean; resetAppConfig: boolean }> {
  const {
    metaConnections,
    metaAppConfigs,
    socialConnections,
    oauthStates,
    oauthPendingSelections,
    postDrafts,
    inboxThreads,
    inboxMessages,
  } = await getCollections();
  const wsId = new ObjectId(workspaceId);
  const resetAppConfig = options?.resetAppConfig !== false;

  let revokedOnMeta = false;
  const existingMeta = await metaConnections.findOne({ workspaceId: wsId });
  if (existingMeta?.encryptedUserToken) {
    try {
      const userToken = decryptSecret(existingMeta.encryptedUserToken);
      await metaGraphFetch<{ success?: boolean }>("/me/permissions", {
        host: "facebook",
        method: "DELETE",
        accessToken: userToken,
      });
      revokedOnMeta = true;
    } catch (err) {
      safeLog("warn", "meta.disconnect.revoke_fallback", {
        workspaceId,
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  const cleanupTasks: Promise<unknown>[] = [
    metaConnections.deleteMany({ workspaceId: wsId }),
    socialConnections.deleteMany({
      workspaceId: wsId,
      platform: { $in: ["facebook", "instagram"] },
    }),
    oauthStates.deleteMany({ workspaceId: wsId }),
    oauthPendingSelections.deleteMany({ workspaceId: wsId }),
    postDrafts.updateMany(
      { workspaceId: wsId },
      { $set: { selectedConnectionIds: [], updatedAt: new Date() } }
    ),
  ];

  if (inboxThreads) {
    cleanupTasks.push(inboxThreads.deleteMany({ workspaceId: wsId }));
  }
  if (inboxMessages) {
    cleanupTasks.push(inboxMessages.deleteMany({ workspaceId: wsId }));
  }

  if (resetAppConfig) {
    cleanupTasks.push(metaAppConfigs.deleteMany({ workspaceId: wsId }));
  }

  await Promise.all(cleanupTasks);
  return { revokedOnMeta, resetAppConfig };
}

export async function handleFacebookOAuthCallback(params: {
  code: string;
  rawState: string;
  userId: string;
  workspaceId: string;
  requestOrigin?: string;
}): Promise<{ selectionId: string; candidateCount: number }> {
  const cfg = await requireWorkspaceMetaAppConfig(params.workspaceId);
  const stateDoc = await consumeOAuthState({
    rawState: params.rawState,
    userId: params.userId,
    workspaceId: params.workspaceId,
    platform: "facebook",
  });

  const { accessToken, expiresAt, scopes } =
    await exchangeFacebookCodeForLongLivedToken({
      code: params.code,
      redirectUri: stateDoc.redirectUri,
      appId: cfg.appId,
      appSecret: cfg.decryptedAppSecret,
    });

  const pages = await fetchAllAuthorizedFacebookPages(accessToken, false);
  const encryptedUserToken = encryptSecret(accessToken);

  const candidates: OAuthCandidateAccount[] = pages
    .filter((p) => Boolean(p.id && p.access_token))
    .map((p) => ({
      externalAccountId: p.id,
      accountName: p.name,
      category: p.category,
      pictureUrl: p.picture?.data?.url,
      tasks: p.tasks || [],
      encryptedUserToken,
      encryptedAccountToken: encryptSecret(p.access_token!),
      tokenExpiresAt: expiresAt,
      grantedScopes: scopes,
    }));

  const selectionToken = generateRandomToken(24);
  const { oauthPendingSelections } = await getCollections();
  const now = new Date();
  await oauthPendingSelections.insertOne({
    selectionTokenHash: sha256Hex(selectionToken),
    workspaceId: new ObjectId(params.workspaceId),
    userId: new ObjectId(params.userId),
    platform: "facebook",
    authMethod: "facebook_login",
    candidates,
    expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
    createdAt: now,
  });

  return { selectionId: selectionToken, candidateCount: candidates.length };
}

interface InstagramShortTokenResponse {
  access_token: string;
  user_id?: string | number;
}

interface InstagramLongTokenResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

interface InstagramMeResponse {
  id?: string;
  user_id?: string;
  username?: string;
  name?: string;
  account_type?: string;
  profile_picture_url?: string;
}

export async function handleInstagramOAuthCallback(params: {
  code: string;
  rawState: string;
  userId: string;
  workspaceId: string;
  requestOrigin?: string;
}): Promise<{ selectionId: string; candidateCount: number }> {
  const cfg = await requireWorkspaceMetaAppConfig(params.workspaceId);
  const stateDoc = await consumeOAuthState({
    rawState: params.rawState,
    userId: params.userId,
    workspaceId: params.workspaceId,
    platform: "instagram",
  });

  let candidates: OAuthCandidateAccount[] = [];

  if (stateDoc.authMethod === "instagram_login") {
    const igAppId = cfg.igAppId || cfg.appId;
    const igAppSecret = cfg.encryptedIgAppSecret
      ? decryptSecret(cfg.encryptedIgAppSecret)
      : cfg.decryptedAppSecret;

    const form = new URLSearchParams({
      client_id: igAppId,
      client_secret: igAppSecret,
      grant_type: "authorization_code",
      redirect_uri: stateDoc.redirectUri,
      code: params.code,
    });

    const shortRes = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      cache: "no-store",
    });
    const shortData = (await shortRes.json()) as InstagramShortTokenResponse & {
      error_message?: string;
    };
    if (!shortRes.ok || !shortData.access_token) {
      throw new Error(
        shortData.error_message ||
          "Failed to exchange Instagram authorization code."
      );
    }

    let longToken = shortData.access_token;
    let expiresIn = 3600;
    try {
      const longUrl = new URL("https://graph.instagram.com/access_token");
      longUrl.searchParams.set("grant_type", "ig_exchange_token");
      longUrl.searchParams.set("client_secret", igAppSecret);
      longUrl.searchParams.set("access_token", shortData.access_token);
      const longRes = await fetch(longUrl.toString(), { cache: "no-store" });
      if (longRes.ok) {
        const longData = (await longRes.json()) as InstagramLongTokenResponse;
        if (longData.access_token) {
          longToken = longData.access_token;
          expiresIn = longData.expires_in ?? 5184000;
        }
      }
    } catch {
      // Keep short-lived token if long-lived exchange fails
    }

    const me = await metaGraphFetch<InstagramMeResponse>("/me", {
      host: "instagram",
      method: "GET",
      query: {
        fields: "user_id,username,name,account_type,profile_picture_url",
      },
      accessToken: longToken,
    });

    const accountType = (me.account_type || "").toUpperCase();
    const isProfessional =
      accountType === "BUSINESS" ||
      accountType === "MEDIA_CREATOR" ||
      accountType === "CREATOR" ||
      accountType === "";

    const igId = String(me.user_id || me.id || shortData.user_id || "");
    if (igId && isProfessional) {
      const encrypted = encryptSecret(longToken);
      candidates = [
        {
          externalAccountId: igId,
          accountName: me.name || me.username || `Instagram ${igId}`,
          username: me.username,
          category: me.account_type || "Professional",
          pictureUrl: me.profile_picture_url,
          encryptedUserToken: encrypted,
          encryptedAccountToken: encrypted,
          tokenExpiresAt: new Date(Date.now() + expiresIn * 1000),
          grantedScopes: INSTAGRAM_DIRECT_LOGIN_SCOPES,
        },
      ];
    }
  } else {
    const { accessToken, expiresAt, scopes } =
      await exchangeFacebookCodeForLongLivedToken({
        code: params.code,
        redirectUri: stateDoc.redirectUri,
        appId: cfg.appId,
        appSecret: cfg.decryptedAppSecret,
      });

    const pages = await fetchAllAuthorizedFacebookPages(accessToken, true);
    const encryptedUserToken = encryptSecret(accessToken);

    const seen = new Set<string>();
    for (const page of pages) {
      const ig = page.instagram_business_account;
      if (!ig?.id || seen.has(ig.id)) continue;
      seen.add(ig.id);

      const tokenForIg = page.access_token || accessToken;
      candidates.push({
        externalAccountId: ig.id,
        accountName: ig.name || ig.username || page.name,
        username: ig.username,
        category: "Instagram Professional",
        pictureUrl: ig.profile_picture_url || page.picture?.data?.url,
        linkedPageId: page.id,
        linkedPageName: page.name,
        encryptedUserToken,
        encryptedAccountToken: encryptSecret(tokenForIg),
        tokenExpiresAt: expiresAt,
        grantedScopes: scopes,
      });
    }
  }

  const selectionToken = generateRandomToken(24);
  const { oauthPendingSelections } = await getCollections();
  const now = new Date();
  await oauthPendingSelections.insertOne({
    selectionTokenHash: sha256Hex(selectionToken),
    workspaceId: new ObjectId(params.workspaceId),
    userId: new ObjectId(params.userId),
    platform: "instagram",
    authMethod: stateDoc.authMethod,
    candidates,
    expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
    createdAt: now,
  });

  return { selectionId: selectionToken, candidateCount: candidates.length };
}

export async function getPendingOAuthSelection(params: {
  selectionId: string;
  workspaceId: string;
  userId: string;
  platform: SocialPlatform;
}) {
  const { oauthPendingSelections, socialConnections } = await getCollections();
  const doc = await oauthPendingSelections.findOne({
    selectionTokenHash: sha256Hex(params.selectionId),
    workspaceId: new ObjectId(params.workspaceId),
    userId: new ObjectId(params.userId),
    platform: params.platform,
  });

  if (!doc || doc.expiresAt.getTime() < Date.now()) {
    return null;
  }

  const existing = await socialConnections
    .find({
      workspaceId: new ObjectId(params.workspaceId),
      platform: params.platform,
      status: "connected",
    })
    .toArray();
  const existingIds = new Set(existing.map((e) => e.externalAccountId));

  return {
    platform: doc.platform,
    authMethod: doc.authMethod,
    candidates: doc.candidates.map((c) => ({
      externalAccountId: c.externalAccountId,
      accountName: c.accountName,
      username: c.username,
      category: c.category,
      pictureUrl: c.pictureUrl,
      linkedPageId: c.linkedPageId,
      linkedPageName: c.linkedPageName,
      tasks: c.tasks || [],
      alreadyConnected: existingIds.has(c.externalAccountId),
    })),
  };
}

export async function commitPendingOAuthSelection(params: {
  selectionId: string;
  workspaceId: string;
  userId: string;
  platform: SocialPlatform;
  selectedAccountIds: string[];
}): Promise<SanitizedSocialConnection[]> {
  const { oauthPendingSelections, socialConnections } = await getCollections();
  const selectionHash = sha256Hex(params.selectionId);
  const wsId = new ObjectId(params.workspaceId);
  const usrId = new ObjectId(params.userId);

  const pending = await oauthPendingSelections.findOne({
    selectionTokenHash: selectionHash,
    workspaceId: wsId,
    userId: usrId,
    platform: params.platform,
  });

  if (!pending || pending.expiresAt.getTime() < Date.now()) {
    throw new Error("Account selection session has expired. Please reconnect.");
  }

  const selectedSet = new Set(params.selectedAccountIds);
  const chosen = pending.candidates.filter((c) =>
    selectedSet.has(c.externalAccountId)
  );

  if (chosen.length === 0) {
    throw new Error("Please select at least one account to connect.");
  }

  const now = new Date();
  const saved: SanitizedSocialConnection[] = [];

  for (const cand of chosen) {
    await socialConnections.updateOne(
      {
        workspaceId: wsId,
        platform: params.platform,
        externalAccountId: cand.externalAccountId,
      },
      {
        $set: {
          connectedByUserId: usrId,
          authMethod: pending.authMethod,
          accountName: cand.accountName,
          username: cand.username,
          category: cand.category,
          pictureUrl: cand.pictureUrl,
          linkedPageId: cand.linkedPageId,
          linkedPageName: cand.linkedPageName,
          encryptedUserToken: cand.encryptedUserToken,
          encryptedAccessToken: cand.encryptedAccountToken,
          tokenExpiresAt: cand.tokenExpiresAt || null,
          grantedScopes: cand.grantedScopes,
          status: "connected",
          lastError: null,
          lastVerifiedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          workspaceId: wsId,
          platform: params.platform,
          externalAccountId: cand.externalAccountId,
          createdAt: now,
        },
      },
      { upsert: true }
    );

    const updated = await socialConnections.findOne({
      workspaceId: wsId,
      platform: params.platform,
      externalAccountId: cand.externalAccountId,
    });
    if (updated) {
      saved.push(sanitizeSocialConnection(updated));
    }
  }

  await oauthPendingSelections.deleteOne({ _id: pending._id });
  return saved;
}

export async function listWorkspaceConnections(
  workspaceId: string,
  platform?: SocialPlatform
): Promise<SanitizedSocialConnection[]> {
  const { socialConnections } = await getCollections();
  const filter: Record<string, unknown> = {
    workspaceId: new ObjectId(workspaceId),
    status: { $ne: "disconnected" },
  };
  if (platform) {
    filter.platform = platform;
  }
  const docs = await socialConnections
    .find(filter)
    .sort({ updatedAt: -1 })
    .toArray();
  return docs.map(sanitizeSocialConnection);
}

export async function disconnectWorkspaceConnection(params: {
  workspaceId: string;
  connectionId: string;
}): Promise<boolean> {
  if (!ObjectId.isValid(params.connectionId)) return false;
  const { socialConnections, inboxThreads, inboxMessages } =
    await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const connId = new ObjectId(params.connectionId);

  const delRes = await socialConnections.deleteOne({
    _id: connId,
    workspaceId: wsId,
  });
  if (delRes.deletedCount > 0) {
    await Promise.all([
      inboxThreads?.deleteMany({ workspaceId: wsId, connectionId: connId }),
      inboxMessages?.deleteMany({ workspaceId: wsId, connectionId: connId }),
    ]);
  }
  return delRes.deletedCount > 0;
}

export async function verifyWorkspaceConnectionStatus(params: {
  workspaceId: string;
  connectionId: string;
}): Promise<SanitizedSocialConnection | null> {
  if (!ObjectId.isValid(params.connectionId)) return null;
  const { socialConnections } = await getCollections();
  const wsId = new ObjectId(params.workspaceId);
  const connId = new ObjectId(params.connectionId);

  const conn = await socialConnections.findOne({
    _id: connId,
    workspaceId: wsId,
  });
  if (!conn) return null;

  try {
    const token = decryptSecret(conn.encryptedAccessToken);
    if (conn.authMethod === "instagram_login") {
      await metaGraphFetch("/me", {
        host: "instagram",
        method: "GET",
        query: { fields: "user_id,username" },
        accessToken: token,
      });
    } else if (conn.platform === "facebook") {
      await metaGraphFetch(`/${conn.externalAccountId}`, {
        host: "facebook",
        method: "GET",
        query: { fields: "id,name" },
        accessToken: token,
      });
    } else {
      await metaGraphFetch(`/${conn.externalAccountId}`, {
        host: "facebook",
        method: "GET",
        query: { fields: "id,username" },
        accessToken: token,
      });
    }

    await socialConnections.updateOne(
      { _id: conn._id, workspaceId: wsId },
      {
        $set: {
          status: "connected",
          lastError: null,
          lastVerifiedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );
  } catch (err) {
    await updateConnectionOnMetaFailure(conn._id!, wsId, err);
  }

  const refreshed = await socialConnections.findOne({
    _id: conn._id,
    workspaceId: wsId,
  });
  return refreshed ? sanitizeSocialConnection(refreshed) : null;
}

export async function updateConnectionOnMetaFailure(
  connectionId: ObjectId,
  workspaceId: ObjectId,
  err: unknown
): Promise<void> {
  if (!(err instanceof MetaApiError)) return;
  if (!err.isAuthError && !err.isPermissionError) return;

  const { socialConnections } = await getCollections();
  const nextStatus = err.isAuthError ? "expired" : "revoked";
  await socialConnections.updateOne(
    { _id: connectionId, workspaceId },
    {
      $set: {
        status: nextStatus,
        lastError: err.message,
        updatedAt: new Date(),
      },
    }
  );
}

export function getGraphVersionBadge(): string {
  return getMetaGraphVersion();
}
