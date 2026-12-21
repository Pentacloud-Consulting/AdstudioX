import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { CrmServiceError, syncCrmListToAudience } from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const syncSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
  listId: z.string().min(1),
  destination: z.enum(["meta", "linkedin"]),
  adAccountId: z.string().min(1),
  audienceName: z.string().min(1).max(160),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid sync payload.",
        },
        { status: 400 }
      );
    }

    const result = await syncCrmListToAudience({
      workspaceId: ctx.workspaceId,
      ...parsed.data,
    });

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.sync.post");
  }
}

