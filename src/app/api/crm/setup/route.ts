import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { getRequestOrigin } from "@/Backend/Config/env";
import {
  deleteCrmAppConfig,
  isHubSpotConfigured,
  isZohoConfigured,
  listCrmAppConfigs,
  maskCrmClientId,
  upsertCrmAppConfig,
  type CrmProvider,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const saveSetupSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
  clientId: z.string().trim().min(4, "Client ID is required."),
  clientSecret: z.string().trim().optional(),
  region: z.enum(["in", "com", "eu", "au"]).optional(),
});

const deleteSetupSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const origin = getRequestOrigin(request);
    const redirectUri = `${origin}/api/crm/callback`;
    const workspaceConfigs = await listCrmAppConfigs(ctx.workspaceId);
    const byProvider = new Map(workspaceConfigs.map((c) => [c.provider, c]));

    const providers: CrmProvider[] = ["hubspot", "zoho"];
    const configs = providers.map((provider) => {
      const ws = byProvider.get(provider);
      const envConfigured =
        provider === "hubspot" ? isHubSpotConfigured() : isZohoConfigured();
      const source = ws ? "workspace" : envConfigured ? "env" : "none";
      return {
        provider,
        configured: source !== "none",
        configSource: source,
        clientIdPreview: ws ? maskCrmClientId(ws.clientId) : null,
        hasSecret: Boolean(ws?.encryptedClientSecret || envConfigured),
        region: ws?.region ?? (provider === "zoho" ? "in" : null),
        updatedAt: ws?.updatedAt ? ws.updatedAt.toISOString() : null,
      };
    });

    return NextResponse.json({
      ok: true,
      redirectUri,
      configs,
    });
  } catch (err) {
    return handleApiError(err, "crm.setup.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = saveSetupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid setup payload.",
        },
        { status: 400 }
      );
    }

    const saved = await upsertCrmAppConfig({
      workspaceId: ctx.workspaceId,
      provider: parsed.data.provider,
      clientId: parsed.data.clientId,
      clientSecret: parsed.data.clientSecret,
      region: parsed.data.region,
      userId: ctx.userId,
    });

    return NextResponse.json({
      ok: true,
      provider: parsed.data.provider,
      clientIdPreview: maskCrmClientId(saved.clientId),
      region: saved.region,
    });
  } catch (err) {
    if (err instanceof Error && /Client (ID|Secret) is required/i.test(err.message)) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 400 }
      );
    }
    return handleApiError(err, "crm.setup.post");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = deleteSetupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid provider (expected hubspot or zoho)." },
        { status: 400 }
      );
    }

    await deleteCrmAppConfig(ctx.workspaceId, parsed.data.provider);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "crm.setup.delete");
  }
}

