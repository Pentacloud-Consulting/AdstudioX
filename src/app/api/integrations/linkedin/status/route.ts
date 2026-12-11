import { NextResponse } from "next/server";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import { linkedInRouteError, unauthorizedLinkedInResponse } from "@/Backend/lib/linkedin/route-utils";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";
import { resolveActiveWorkspaceConnector } from "@/Backend/Storage/core";

export async function GET() {
  try {
    const org = await getAuthenticatedStorageOrg();
    if (!org) return unauthorizedLinkedInResponse();

    const connection = await linkedInStore.getConnectionByClient(org.email, "ads");
    const accounts = connection
      ? await linkedInStore.getAdAccountsByClient(org.email)
      : [];
    const storageConnector = await resolveActiveWorkspaceConnector(org.orgId);

    return NextResponse.json({
      ok: true,
      connected: connection?.status === "connected",
      status: connection?.status ?? "disconnected",
      grantedScopes: connection?.grantedScopes ?? [],
      accessTokenExpiresAt: connection?.accessTokenExpiresAt ?? null,
      hasRefreshToken: Boolean(connection?.encryptedRefreshToken),
      adAccounts: accounts.map((account) => ({
        accountId: account.accountId,
        name: account.name,
        status: account.status,
        currency: account.currency,
      })),
      storageConnected: Boolean(storageConnector),
      storageProvider: storageConnector?.provider ?? null,
    });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
