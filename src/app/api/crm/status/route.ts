import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  isHubSpotConfigured,
  isZohoConfigured,
  listCrmConnections,
  type CrmProvider,
  type CrmPublicConnection,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const docs = await listCrmConnections(ctx.workspaceId);
    const byProvider = new Map(docs.map((d) => [d.provider, d]));

    const providers: CrmProvider[] = ["hubspot", "zoho"];
    const connections: CrmPublicConnection[] = providers.map((provider) => {
      const doc = byProvider.get(provider);
      const configured =
        provider === "hubspot" ? isHubSpotConfigured() : isZohoConfigured();
      return {
        provider,
        status: doc?.status ?? "disconnected",
        accountLabel: doc?.accountLabel ?? null,
        connectedByUserId: doc?.connectedByUserId ?? null,
        connectedAt: doc?.createdAt ? doc.createdAt.toISOString() : null,
        updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
        configured,
        region: doc?.region ?? null,
        lastError: doc?.lastError ?? null,
      };
    });

    return NextResponse.json({ ok: true, connections });
  } catch (err) {
    return handleApiError(err, "crm.status.get");
  }
}

