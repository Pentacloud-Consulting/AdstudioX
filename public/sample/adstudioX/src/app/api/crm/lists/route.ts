import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  listHubSpotContactLists,
  listZohoContactLists,
  type CrmProvider,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const providerRaw = url.searchParams.get("provider")?.toLowerCase();
    const provider: CrmProvider | null =
      providerRaw === "hubspot" || providerRaw === "zoho" ? providerRaw : null;
    if (!provider) {
      return NextResponse.json(
        { ok: false, error: "Invalid provider (expected hubspot or zoho)." },
        { status: 400 }
      );
    }

    const lists =
      provider === "hubspot"
        ? await listHubSpotContactLists(ctx.workspaceId)
        : await listZohoContactLists(ctx.workspaceId);

    return NextResponse.json({ ok: true, lists });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.lists.get");
  }
}

