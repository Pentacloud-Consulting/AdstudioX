import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { CrmServiceError, previewCrmReportBeforeImport } from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const previewSchema = z.object({
  provider: z.enum(["hubspot", "zoho"]),
  reportId: z.string().trim().min(1, "reportId is required."),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: parsed.error.issues[0]?.message || "Invalid preview payload.",
        },
        { status: 400 }
      );
    }

    const preview = await previewCrmReportBeforeImport({
      workspaceId: ctx.workspaceId,
      provider: parsed.data.provider,
      reportId: parsed.data.reportId,
    });

    return NextResponse.json({
      ok: true,
      ...preview,
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.preview.post");
  }
}

