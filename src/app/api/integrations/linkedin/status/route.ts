import { NextResponse } from "next/server";
import {
  isLinkedInDevInfoEnabled,
  isLinkedInMemberEnabled,
} from "@/Backend/lib/linkedin/config";
import {
  linkedInRouteError,
  unauthorizedLinkedInResponse,
} from "@/Backend/lib/linkedin/route-utils";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import { communityUsageTracker } from "@/Backend/lib/linkedin/usage";
import { resolveActiveWorkspaceConnector } from "@/Backend/Storage/core";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

export async function GET() {
  try {
    const org = await getAuthenticatedStorageOrg();
    if (!org) return unauthorizedLinkedInResponse();

    const clientId = org.email;
    const memberEnabled = isLinkedInMemberEnabled();
    const devMode = isLinkedInDevInfoEnabled();

    const [
      adsConnection,
      accounts,
      communityConnection,
      pages,
      memberConnection,
      storageConnector,
    ] = await Promise.all([
      linkedInStore.getConnectionByClient(clientId, "ads"),
      linkedInStore.getAdAccountsByClient(clientId),
      linkedInStore.getConnectionByClient(clientId, "community"),
      linkedInStore.getOrganizationPagesByClient(clientId),
      memberEnabled
        ? linkedInStore.getConnectionByClient(clientId, "member")
        : Promise.resolve(null),
      resolveActiveWorkspaceConnector(org.orgId),
    ]);

    const connected = Boolean(
      adsConnection && adsConnection.status === "connected"
    );
    const communityConnected = Boolean(
      communityConnection && communityConnection.status === "connected"
    );
    const memberConnected = Boolean(
      memberConnection && memberConnection.status === "connected"
    );

    return NextResponse.json({
      ok: true,
      devMode,
      memberEnabled,
      connected,
      status: adsConnection?.status ?? "not_connected",
      grantedScopes: adsConnection?.grantedScopes ?? [],
      adAccountCount: accounts.length,
      accessTokenExpiresAt: adsConnection?.accessTokenExpiresAt ?? null,
      hasRefreshToken: Boolean(adsConnection?.encryptedRefreshToken),
      adAccounts: accounts.map((acc) => ({
        accountId: acc.accountId,
        name: acc.name,
        status: acc.status,
        currency: acc.currency,
      })),
      storageConnected: Boolean(storageConnector),
      storageProvider: storageConnector?.provider ?? null,
      community: {
        connected: communityConnected,
        status: communityConnection?.status ?? "not_connected",
        pageCount: pages.length,
        accessTokenExpiresAt: communityConnection?.accessTokenExpiresAt ?? null,
        hasRefreshToken: Boolean(communityConnection?.encryptedRefreshToken),
        usage: communityUsageTracker.getSnapshot(clientId),
        pages: pages.map((page) => ({
          organizationId: page.organizationId,
          urn: page.urn,
          name: page.name,
          vanityName: page.vanityName ?? null,
          logoUrl: page.logoUrl ?? null,
          role: page.role,
        })),
      },
      member: {
        connected: memberConnected,
        status: memberConnection?.status ?? "not_connected",
        personUrn: memberConnection?.personUrn ?? null,
        accessTokenExpiresAt: memberConnection?.accessTokenExpiresAt ?? null,
        hasRefreshToken: Boolean(memberConnection?.encryptedRefreshToken),
      },
    });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
