import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "@/Backend/Security/crypto";

const wsA = new ObjectId();
const wsB = new ObjectId();
const userA = new ObjectId();
const userB = new ObjectId();

const appConfigStore: Array<Record<string, unknown>> = [];
const metaConnStore: Array<Record<string, unknown>> = [];
const socialConnStore: Array<Record<string, unknown>> = [];
const oauthStateStore: Array<Record<string, unknown>> = [];
const pendingSelStore: Array<Record<string, unknown>> = [];
const postDraftsStore: Array<Record<string, unknown>> = [];

function matchQuery(
  doc: Record<string, unknown>,
  query: Record<string, unknown>
): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (v instanceof ObjectId) {
      return doc[k] instanceof ObjectId && (doc[k] as ObjectId).equals(v);
    }
    if (v && typeof v === "object" && "$in" in (v as Record<string, unknown>)) {
      return ((v as { $in: unknown[] }).$in || []).includes(doc[k]);
    }
    if (v && typeof v === "object" && "$ne" in (v as Record<string, unknown>)) {
      return doc[k] !== (v as { $ne: unknown }).$ne;
    }
    return doc[k] === v;
  });
}

vi.mock("@/Backend/DB/models", () => ({
  getCollections: async () => ({
    metaAppConfigs: {
      findOne: async (query: Record<string, unknown>) =>
        appConfigStore.find((d) => matchQuery(d, query)) || null,
      updateOne: async (
        filter: Record<string, unknown>,
        update: {
          $set?: Record<string, unknown>;
          $setOnInsert?: Record<string, unknown>;
        }
      ) => {
        const idx = appConfigStore.findIndex((d) => matchQuery(d, filter));
        if (idx >= 0) {
          Object.assign(appConfigStore[idx], update.$set || {});
        } else {
          appConfigStore.push({
            _id: new ObjectId(),
            ...(update.$setOnInsert || {}),
            ...(update.$set || {}),
          });
        }
      },
      deleteOne: async (filter: Record<string, unknown>) => {
        const idx = appConfigStore.findIndex((d) => matchQuery(d, filter));
        if (idx >= 0) appConfigStore.splice(idx, 1);
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        for (let i = appConfigStore.length - 1; i >= 0; i--) {
          if (matchQuery(appConfigStore[i], filter)) appConfigStore.splice(i, 1);
        }
      },
    },
    metaConnections: {
      findOne: async (query: Record<string, unknown>) =>
        metaConnStore.find((d) => matchQuery(d, query)) || null,
      updateOne: async (
        filter: Record<string, unknown>,
        update: {
          $set?: Record<string, unknown>;
          $setOnInsert?: Record<string, unknown>;
        }
      ) => {
        const idx = metaConnStore.findIndex((d) => matchQuery(d, filter));
        if (idx >= 0) {
          Object.assign(metaConnStore[idx], update.$set || {});
        } else {
          metaConnStore.push({
            _id: new ObjectId(),
            ...(update.$setOnInsert || {}),
            ...(update.$set || {}),
          });
        }
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        for (let i = metaConnStore.length - 1; i >= 0; i--) {
          if (matchQuery(metaConnStore[i], filter)) metaConnStore.splice(i, 1);
        }
      },
    },
    socialConnections: {
      find: (query: Record<string, unknown>) => ({
        sort: () => ({
          toArray: async () =>
            socialConnStore.filter((d) => matchQuery(d, query)),
        }),
        toArray: async () =>
          socialConnStore.filter((d) => matchQuery(d, query)),
      }),
      findOne: async (query: Record<string, unknown>) =>
        socialConnStore.find((d) => matchQuery(d, query)) || null,
      countDocuments: async (query: Record<string, unknown>) =>
        socialConnStore.filter((d) => matchQuery(d, query)).length,
      updateOne: async (
        filter: Record<string, unknown>,
        update: {
          $set?: Record<string, unknown>;
          $setOnInsert?: Record<string, unknown>;
        }
      ) => {
        const idx = socialConnStore.findIndex((d) => matchQuery(d, filter));
        if (idx >= 0) {
          Object.assign(socialConnStore[idx], update.$set || {});
        } else {
          socialConnStore.push({
            _id: new ObjectId(),
            ...(update.$setOnInsert || {}),
            ...(update.$set || {}),
          });
        }
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        for (let i = socialConnStore.length - 1; i >= 0; i--) {
          if (matchQuery(socialConnStore[i], filter)) socialConnStore.splice(i, 1);
        }
      },
    },
    oauthStates: {
      insertOne: async (doc: Record<string, unknown>) => {
        oauthStateStore.push({ _id: new ObjectId(), ...doc });
      },
      findOneAndDelete: async (query: Record<string, unknown>) => {
        const idx = oauthStateStore.findIndex((d) => matchQuery(d, query));
        if (idx < 0) return null;
        return oauthStateStore.splice(idx, 1)[0];
      },
      deleteMany: async (filter: Record<string, unknown>) => {
        for (let i = oauthStateStore.length - 1; i >= 0; i--) {
          if (matchQuery(oauthStateStore[i], filter)) oauthStateStore.splice(i, 1);
        }
      },
    },
    oauthPendingSelections: {
      deleteMany: async (filter: Record<string, unknown>) => {
        for (let i = pendingSelStore.length - 1; i >= 0; i--) {
          if (matchQuery(pendingSelStore[i], filter)) pendingSelStore.splice(i, 1);
        }
      },
    },
    postDrafts: {
      updateMany: async (
        filter: Record<string, unknown>,
        update: { $set?: Record<string, unknown> }
      ) => {
        for (const d of postDraftsStore) {
          if (matchQuery(d, filter)) {
            Object.assign(d, update.$set || {});
          }
        }
      },
    },
  }),
}));

import {
  connectSelectedWorkspaceAccounts,
  createOAuthAuthorizationUrl,
  disconnectWorkspaceMetaIntegration,
  discoverWorkspaceMetaAccounts,
  getWorkspaceMetaStatus,
  handleUnifiedMetaOAuthCallback,
  saveWorkspaceMetaAppConfig,
} from "@/Backend/Meta/oauth";

describe("Per-User & Per-Workspace Meta Integration Flow", () => {
  beforeEach(() => {
    appConfigStore.length = 0;
    metaConnStore.length = 0;
    socialConnStore.length = 0;
    oauthStateStore.length = 0;
    pendingSelStore.length = 0;
    postDraftsStore.length = 0;
    vi.restoreAllMocks();
  });

  it("starts completely disconnected with zero default/env Meta accounts", async () => {
    const statusA = await getWorkspaceMetaStatus(
      wsA.toHexString(),
      "https://adstudiox.com"
    );
    expect(statusA.appConfigured).toBe(false);
    expect(statusA.metaConnected).toBe(false);
    expect(statusA.metaAccount).toBeNull();
    expect(statusA.facebookCount).toBe(0);
    expect(statusA.instagramCount).toBe(0);
  });

  it("encrypts per-workspace Meta App secret, completes OAuth, unlocks FB & IG discovery, and isolates workspaces", async () => {
    // 1. Workspace A configures its own Meta App
    await saveWorkspaceMetaAppConfig({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      appId: "1148252254788274",
      appSecret: "super_secret_meta_app_key",
      igLoginFlow: "facebook_login",
    });

    // Ensure secret is encrypted at rest and never exposed in status
    expect(appConfigStore[0].encryptedAppSecret).not.toContain(
      "super_secret_meta_app_key"
    );
    expect(decryptSecret(String(appConfigStore[0].encryptedAppSecret))).toBe(
      "super_secret_meta_app_key"
    );

    const statusBefore = await getWorkspaceMetaStatus(wsA.toHexString());
    expect(statusBefore.appConfigured).toBe(true);
    expect(statusBefore.metaConnected).toBe(false);
    expect(JSON.stringify(statusBefore)).not.toContain(
      "super_secret_meta_app_key"
    );

    // Workspace B still has NO Meta setup
    const statusB = await getWorkspaceMetaStatus(wsB.toHexString());
    expect(statusB.appConfigured).toBe(false);
    expect(statusB.metaConnected).toBe(false);

    // 2. Initiate unified Meta OAuth for Workspace A
    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
      platform: "meta",
      requestOrigin: "https://adstudiox.com",
    });
    const authUrl = new URL(authorizationUrl);
    const rawState = authUrl.searchParams.get("state")!;
    expect(authUrl.searchParams.get("client_id")).toBe("1148252254788274");

    // 3. Mock Meta Graph API responses for callback + discovery
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("/oauth/access_token")) {
          return new Response(
            JSON.stringify({ access_token: "meta_user_tok_A", expires_in: 5184000 }),
            { status: 200 }
          );
        }
        if (u.includes("/me/permissions")) {
          return new Response(
            JSON.stringify({
              data: [
                { permission: "pages_manage_posts", status: "granted" },
                { permission: "instagram_content_publish", status: "granted" },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/me/accounts")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "fb_page_1",
                  name: "Ad Studio X Page",
                  access_token: "fb_page_tok_1",
                  instagram_business_account: {
                    id: "ig_17841478866435811",
                    username: "adstudioxofficial",
                    name: "Ad Studio X Official",
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/me")) {
          return new Response(
            JSON.stringify({ id: "meta_user_1", name: "Waseem Pentacloud" }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const cbRes = await handleUnifiedMetaOAuthCallback({
      code: "oauth_code_123",
      rawState,
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
      requestOrigin: "https://adstudiox.com",
    });
    expect(cbRes.metaUserName).toBe("Waseem Pentacloud");
    expect(cbRes.connectedFacebookCount).toBe(1);
    expect(cbRes.connectedInstagramCount).toBe(1);

    const statusAfter = await getWorkspaceMetaStatus(wsA.toHexString());
    expect(statusAfter.metaConnected).toBe(true);
    expect(statusAfter.metaAccount?.metaUserName).toBe("Waseem Pentacloud");
    expect(statusAfter.facebookCount).toBe(1);
    expect(statusAfter.instagramCount).toBe(1);

    // 4. Discover confirms both authorized accounts are already connected; reconnect idempotently works
    const fbDiscovered = await discoverWorkspaceMetaAccounts({
      workspaceId: wsA.toHexString(),
      platform: "facebook",
    });
    expect(fbDiscovered).toHaveLength(1);
    expect(fbDiscovered[0].accountName).toBe("Ad Studio X Page");
    expect(fbDiscovered[0].connected).toBe(true);

    const igDiscovered = await discoverWorkspaceMetaAccounts({
      workspaceId: wsA.toHexString(),
      platform: "instagram",
    });
    expect(igDiscovered).toHaveLength(1);
    expect(igDiscovered[0].username).toBe("adstudioxofficial");
    expect(igDiscovered[0].connected).toBe(true);

    await connectSelectedWorkspaceAccounts({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      platform: "facebook",
      selectedAccountIds: ["fb_page_1"],
    });
    await connectSelectedWorkspaceAccounts({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      platform: "instagram",
      selectedAccountIds: ["ig_17841478866435811"],
    });

    const finalStatusA = await getWorkspaceMetaStatus(wsA.toHexString());
    expect(finalStatusA.facebookCount).toBe(1);
    expect(finalStatusA.instagramCount).toBe(1);

    // Workspace B remains isolated
    await expect(
      discoverWorkspaceMetaAccounts({
        workspaceId: wsB.toHexString(),
        platform: "facebook",
      })
    ).rejects.toThrow(/not connected/i);

    // Disconnect Meta purges Meta connection & all FB/IG connections for Workspace A
    await disconnectWorkspaceMetaIntegration(wsA.toHexString());
    const disconnectedStatusA = await getWorkspaceMetaStatus(wsA.toHexString());
    expect(disconnectedStatusA.appConfigured).toBe(false);
    expect(disconnectedStatusA.metaConnected).toBe(false);
    expect(disconnectedStatusA.facebookCount).toBe(0);
    expect(disconnectedStatusA.instagramCount).toBe(0);
    expect(userB).not.toEqual(userA);
  });

  it("uses config_id and omits raw scope when Facebook Login for Business Configuration ID is set", async () => {
    await saveWorkspaceMetaAppConfig({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      appId: "1148252254788274",
      appSecret: "super_secret_meta_app_key",
      fbLoginConfigId: "987654321012345",
      igLoginFlow: "facebook_login",
    });

    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
      platform: "meta",
      requestOrigin: "https://adstudiox.com",
    });

    const authUrl = new URL(authorizationUrl);
    expect(authUrl.searchParams.get("config_id")).toBe("987654321012345");
    expect(authUrl.searchParams.get("override_default_response_type")).toBe("true");
    expect(authUrl.searchParams.has("scope")).toBe(false);
  });

  it("discovers BISU System User Instagram accounts via /me/assigned_instagram_accounts even without a linked Facebook Page", async () => {
    metaConnStore.push({
      _id: new ObjectId(),
      workspaceId: wsA,
      connectedByUserId: userA,
      metaUserId: "122109386782543832",
      metaUserName: "Ad Studio X System User",
      encryptedUserToken: (await import("@/Backend/Security/crypto")).encryptSecret("bisu_tok_123"),
      grantedScopes: ["instagram_basic", "instagram_content_publish"],
      status: "connected",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("/me/accounts")) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        if (u.includes("/me/assigned_instagram_accounts")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "17841478866435811",
                  username: "adstudioxofficial",
                  name: "Ad Studio X Official",
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      })
    );

    const discovered = await discoverWorkspaceMetaAccounts({
      workspaceId: wsA.toHexString(),
      platform: "instagram",
    });
    expect(discovered).toHaveLength(1);
    expect(discovered[0].username).toBe("adstudioxofficial");
    expect(discovered[0].externalAccountId).toBe("17841478866435811");
  });

  it("revokes permissions on Meta, clears drafts, leaves other tenants untouched, and forces reauthentication on account switch", async () => {
    const { encryptSecret } = await import("@/Backend/Security/crypto");
    appConfigStore.push({
      _id: new ObjectId(),
      workspaceId: wsA,
      configuredByUserId: userA,
      appId: "1148252254788274",
      encryptedAppSecret: encryptSecret("app_secret_a"),
      fbLoginConfigId: "2392971563613095",
      igLoginFlow: "facebook_login",
    });
    metaConnStore.push(
      {
        _id: new ObjectId(),
        workspaceId: wsA,
        connectedByUserId: userA,
        metaUserId: "meta_a",
        metaUserName: "Meta User A",
        encryptedUserToken: encryptSecret("tok_user_a"),
        grantedScopes: ["pages_manage_posts"],
        status: "connected",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: new ObjectId(),
        workspaceId: wsB,
        connectedByUserId: userB,
        metaUserId: "meta_b",
        metaUserName: "Meta User B",
        encryptedUserToken: encryptSecret("tok_user_b"),
        grantedScopes: ["pages_manage_posts"],
        status: "connected",
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );
    socialConnStore.push(
      {
        _id: new ObjectId(),
        workspaceId: wsA,
        platform: "facebook",
        externalAccountId: "page_a",
        status: "connected",
      },
      {
        _id: new ObjectId(),
        workspaceId: wsB,
        platform: "facebook",
        externalAccountId: "page_b",
        status: "connected",
      }
    );
    postDraftsStore.push({
      _id: new ObjectId(),
      workspaceId: wsA,
      selectedConnectionIds: ["conn_a"],
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/me/permissions") && init?.method === "DELETE") {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const discRes = await disconnectWorkspaceMetaIntegration(wsA.toHexString());
    expect(discRes.revokedOnMeta).toBe(true);
    expect(discRes.resetAppConfig).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Workspace A returns completely to initial unconfigured state; Workspace B untouched
    expect(await getWorkspaceMetaStatus(wsA.toHexString())).toMatchObject({
      appConfigured: false,
      maskedAppId: null,
      fbLoginConfigId: null,
      metaConnected: false,
      metaAccount: null,
      facebookCount: 0,
      instagramCount: 0,
    });
    expect(
      appConfigStore.some(
        (c) => c.workspaceId instanceof ObjectId && c.workspaceId.equals(wsA)
      )
    ).toBe(false);
    expect(await getWorkspaceMetaStatus(wsB.toHexString())).toMatchObject({
      metaConnected: true,
      facebookCount: 1,
    });
    expect(postDraftsStore[0].selectedConnectionIds).toEqual([]);

    // Workspace A can now set up a brand-new Meta account from scratch (e.g. ABC Company)
    await saveWorkspaceMetaAppConfig({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      appId: "9988776655443322",
      appSecret: "abc_company_secret",
      fbLoginConfigId: "5544332211009988",
      igLoginFlow: "facebook_login",
    });

    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
      platform: "meta",
      requestOrigin: "https://adstudiox.com",
      forceReauth: true,
    });
    const url = new URL(authorizationUrl);
    expect(url.searchParams.get("client_id")).toBe("9988776655443322");
    expect(url.searchParams.get("auth_type")).toBe("reauthenticate");
    expect(url.searchParams.get("config_id")).toBe("5544332211009988");
  });

  it("auto-syncs BISU assigned Pages & IG accounts during OAuth callback and replaces old user assets on direct switch", async () => {
    await saveWorkspaceMetaAppConfig({
      workspaceId: wsA.toHexString(),
      userId: userA.toHexString(),
      appId: "1148252254788274",
      appSecret: "super_secret_meta_app_key",
      fbLoginConfigId: "2392971563613095",
      igLoginFlow: "facebook_login",
    });

    // Seed stale connection from an old Meta user on wsA
    metaConnStore.push({
      _id: new ObjectId(),
      workspaceId: wsA,
      metaUserId: "old_meta_user",
      metaUserName: "Old Meta Account",
      encryptedUserToken: encryptSecret("old_tok"),
      status: "connected",
    });
    socialConnStore.push({
      _id: new ObjectId(),
      workspaceId: wsA,
      platform: "facebook",
      externalAccountId: "stale_page_from_old_user",
      accountName: "Stale Page",
      status: "connected",
    });

    const { authorizationUrl } = await createOAuthAuthorizationUrl({
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
      platform: "meta",
      requestOrigin: "https://adstudiox.com",
      forceReauth: true,
    });
    const rawState = new URL(authorizationUrl).searchParams.get("state")!;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.includes("/oauth/access_token")) {
          return new Response(
            JSON.stringify({ access_token: "bisu_tok_new", expires_in: 5184000 }),
            { status: 200 }
          );
        }
        if (u.includes("/me/permissions")) {
          return new Response(
            JSON.stringify({
              data: [
                { permission: "pages_manage_posts", status: "granted" },
                { permission: "instagram_content_publish", status: "granted" },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/me/accounts")) {
          return new Response(JSON.stringify({ data: [] }), { status: 200 });
        }
        if (u.includes("/me/assigned_pages")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "1528280580364580",
                  name: "Pentacloud Software Design and Development LLC",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/me/assigned_instagram_accounts")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  id: "17841478866435811",
                  username: "adstudioxofficial",
                  name: "Ad Studio X",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u.includes("/debug_token")) {
          return new Response(
            JSON.stringify({ data: { granular_scopes: [] } }),
            { status: 200 }
          );
        }
        if (u.includes("/me")) {
          return new Response(
            JSON.stringify({
              id: "122109388785563522",
              name: "Ad Studio X System User",
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const cb = await handleUnifiedMetaOAuthCallback({
      code: "bisu_code",
      rawState,
      userId: userA.toHexString(),
      workspaceId: wsA.toHexString(),
    });

    expect(cb.connectedFacebookCount).toBe(1);
    expect(cb.connectedInstagramCount).toBe(1);

    // Old Meta user's page was purged and replaced with the newly authorized ones
    expect(
      socialConnStore.some((s) => s.externalAccountId === "stale_page_from_old_user")
    ).toBe(false);
    expect(
      socialConnStore.some(
        (s) =>
          s.workspaceId instanceof ObjectId &&
          s.workspaceId.equals(wsA) &&
          s.platform === "facebook" &&
          s.externalAccountId === "1528280580364580"
      )
    ).toBe(true);
    expect(
      socialConnStore.some(
        (s) =>
          s.workspaceId instanceof ObjectId &&
          s.workspaceId.equals(wsA) &&
          s.platform === "instagram" &&
          s.externalAccountId === "17841478866435811"
      )
    ).toBe(true);
    // Workspace B remains isolated
    expect(
      socialConnStore.filter(
        (s) => s.workspaceId instanceof ObjectId && s.workspaceId.equals(wsB)
      )
    ).toHaveLength(0);
  });
});

