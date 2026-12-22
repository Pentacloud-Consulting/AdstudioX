import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { createMetaLookalikeAudience, CrmServiceError } from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const lookalikeSchema = z.object({
  adAccountId: z.string().min(1),
  originAudienceId: z.string().min(1),
  name: z.string().min(1).max(160),
  country: z.string().length(2),
  ratioPercent: z.number().min(1).max(10),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = lookalikeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message || "Invalid lookalike payload.",
        },
        { status: 400 }
      );
    }

    const lookalike = await createMetaLookalikeAudience({
      workspaceId: ctx.workspaceId,
      ...parsed.data,
    });

    return NextResponse.json({ ok: true, lookalike });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.audience_upload.lookalike.post");
  }
}

