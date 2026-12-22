import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  clearWorkspaceMetaAdsToken,
  saveWorkspaceMetaAdsToken,
} from "@/Backend/Meta/oauth";

const bodySchema = z.object({
  adsToken: z.string().trim().min(20, "Paste a valid Meta Marketing API token."),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const raw = await request.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid Meta Marketing token.",
        },
        { status: 400 }
      );
    }

    const res = await saveWorkspaceMetaAdsToken({
      workspaceId: ctx.workspaceId,
      adsToken: parsed.data.adsToken,
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return handleApiError(err, "meta.ads_token.save");
  }
}

export async function DELETE() {
  try {
    const ctx = await requireWorkspaceSession();
    await clearWorkspaceMetaAdsToken(ctx.workspaceId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "meta.ads_token.delete");
  }
}

