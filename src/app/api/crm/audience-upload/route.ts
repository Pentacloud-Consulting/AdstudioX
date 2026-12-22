import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  getAudienceUploadContext,
  uploadImportedReportToAdManager,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const uploadSchema = z.object({
  channel: z.enum(["instagram", "facebook", "linkedin"]),
  reportProvider: z.enum(["hubspot", "zoho", "zapier"]),
  reportId: z.string().min(1),
  adAccountId: z.string().min(1),
  audienceName: z.string().min(1).max(160),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const context = await getAudienceUploadContext(ctx.workspaceId);
    return NextResponse.json({ ok: true, context });
  } catch (err) {
    return handleApiError(err, "crm.audience_upload.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = uploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid upload payload.",
        },
        { status: 400 }
      );
    }

    const result = await uploadImportedReportToAdManager({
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
    return handleApiError(err, "crm.audience_upload.post");
  }
}

