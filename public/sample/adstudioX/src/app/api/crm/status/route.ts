import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  isHubSpotConfigured,
  isZohoConfigured,
  listCrmAppConfigs,
  listCrmConnections,
  maskCrmClientId,
  type CrmConfigSource,
  type CrmProvider,
  type CrmPublicConnection,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const [docs, appConfigs] = await Promise.all([
      listCrmConnections(ctx.workspaceId),
      listCrmAppConfigs(ctx.workspaceId),
    ]);
    const byProvider = new Map(docs.map((d) => [d.provider, d]));
    const configByProvider = new Map(appConfigs.map((c) => [c.provider, c]));

    const providers: CrmProvider[] = ["hubspot", "zoho"];
    const connections: CrmPublicConnection[] = providers.map((provider) => {
      const doc = byProvider.get(provider);
      const appCfg = configByProvider.get(provider);
      const envConfigured =
        provider === "hubspot" ? isHubSpotConfigured() : isZohoConfigured();
      const configSource: CrmConfigSource = appCfg
        ? "workspace"
        : envConfigured
        ? "env"
        : "none";
      return {
        provider,
        status: doc?.status ?? "disconnected",
        accountLabel: doc?.accountLabel ?? null,
        connectedByUserId: doc?.connectedByUserId ?? null,
        connectedAt: doc?.createdAt ? doc.createdAt.toISOString() : null,
        updatedAt: doc?.updatedAt ? doc.updatedAt.toISOString() : null,
        configured: configSource !== "none",
        configSource,
        clientIdPreview: appCfg ? maskCrmClientId(appCfg.clientId) : null,
        region: doc?.region ?? appCfg?.region ?? (provider === "zoho" ? "in" : null),
        lastError: doc?.lastError ?? null,
      };
    });

    return NextResponse.json({ ok: true, connections });
  } catch (err) {
    return handleApiError(err, "crm.status.get");
  }
}

