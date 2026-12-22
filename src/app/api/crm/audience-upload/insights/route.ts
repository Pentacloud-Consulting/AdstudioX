import { NextRequest, NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  fetchAdManagerInsights,
  type AudienceUploadChannel,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const VALID_CHANNELS = new Set<AudienceUploadChannel>([
  "instagram",
  "facebook",
  "linkedin",
]);

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireWorkspaceSession();
    const channelRaw = req.nextUrl.searchParams.get("channel") || "";
    const adAccountId = req.nextUrl.searchParams.get("adAccountId") || "";

    if (!VALID_CHANNELS.has(channelRaw as AudienceUploadChannel)) {
      return NextResponse.json(
        { ok: false, error: "channel must be instagram, facebook, or linkedin." },
        { status: 400 }
      );
    }
    if (!adAccountId.trim()) {
      return NextResponse.json(
        { ok: false, error: "adAccountId is required." },
        { status: 400 }
      );
    }

    const insights = await fetchAdManagerInsights({
      workspaceId: ctx.workspaceId,
      channel: channelRaw as AudienceUploadChannel,
      adAccountId,
    });

    return NextResponse.json({ ok: true, insights });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.audience_upload.insights.get");
  }
}

