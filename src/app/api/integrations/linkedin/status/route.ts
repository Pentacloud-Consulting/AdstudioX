import { NextResponse } from "next/server";
import {
  isLinkedInDevInfoEnabled,
  isLinkedInMemberEnabled,
} from "@/Backend/lib/linkedin/config";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { getLinkedInPermissions } from "@/Backend/lib/linkedin/policy";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import { mongoCommunityUsageTracker } from "@/Backend/lib/linkedin/usage";
import { resolveActiveWorkspaceConnector } from "@/Backend/Storage/core";

export async function GET() {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    const memberEnabled = isLinkedInMemberEnabled();
    const devMode = isLinkedInDevInfoEnabled();
    const permissions = getLinkedInPermissions(ctx.role);

    const [
      adsConnection,
      accounts,
      communityConnection,
      pages,
      memberConnection,
      storageConnector,
      usage,
    ] = await Promise.all([
      linkedInStore.getConnectionByWorkspace(workspaceId, "ads"),
      linkedInStore.getAdAccountsByWorkspace(workspaceId),
      linkedInStore.getConnectionByWorkspace(workspaceId, "community"),
      linkedInStore.getOrganizationPagesByWorkspace(workspaceId),
      memberEnabled
        ? linkedInStore.getConnectionByWorkspace(workspaceId, "member")
        : Promise.resolve(null),
      resolveActiveWorkspaceConnector(workspaceId),
      mongoCommunityUsageTracker.getSnapshot(workspaceId),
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
      role: ctx.role,
      permissions,
      connected,
      status: adsConnection?.status ?? "not_connected",
      grantedScopes: adsConnection?.grantedScopes ?? [],
      adAccountCount: accounts.length,
      connectedByUserId: adsConnection?.connectedByUserId ?? null,
      connectedAt: adsConnection?.createdAt ?? null,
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
        connectedByUserId: communityConnection?.connectedByUserId ?? null,
        connectedAt: communityConnection?.createdAt ?? null,
        accessTokenExpiresAt: communityConnection?.accessTokenExpiresAt ?? null,
        hasRefreshToken: Boolean(communityConnection?.encryptedRefreshToken),
        usage,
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
        connectedByUserId: memberConnection?.connectedByUserId ?? null,
        connectedAt: memberConnection?.createdAt ?? null,
        accessTokenExpiresAt: memberConnection?.accessTokenExpiresAt ?? null,
        hasRefreshToken: Boolean(memberConnection?.encryptedRefreshToken),
      },
    });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
