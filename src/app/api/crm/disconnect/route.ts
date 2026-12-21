import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { deleteCrmConnection } from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const disconnectSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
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
    await deleteCrmConnection(ctx.workspaceId, parsed.data.provider);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "crm.disconnect.post");
  }
}

