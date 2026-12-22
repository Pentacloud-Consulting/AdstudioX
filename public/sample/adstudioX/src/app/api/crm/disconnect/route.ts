import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteAllImportedCrmDataForProvider,
  deleteCrmAppConfig,
  deleteCrmConnection,
  revokeHubSpotConnectionTokens,
  revokeZohoConnectionTokens,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const disconnectSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
  clearCredentials: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = disconnectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid provider (expected hubspot or zoho)." },
        { status: 400 }
      );
    }

    const { provider, clearCredentials } = parsed.data;
    if (provider === "hubspot") {
      await revokeHubSpotConnectionTokens(ctx.workspaceId);
    } else {
      await revokeZohoConnectionTokens(ctx.workspaceId);
    }

    await Promise.all([
      deleteCrmConnection(ctx.workspaceId, provider),
      clearCredentials
        ? deleteCrmAppConfig(ctx.workspaceId, provider)
        : Promise.resolve(false),
      deleteAllImportedCrmDataForProvider(ctx.workspaceId, provider),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "crm.disconnect.post");
  }
}

