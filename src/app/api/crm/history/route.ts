import { NextRequest, NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { listCrmSyncHistory } from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireWorkspaceSession();
    const limitParam = req.nextUrl.searchParams.get("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 20;
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 20;

    const history = await listCrmSyncHistory(ctx.workspaceId, limit);
    return NextResponse.json({ ok: true, history });
  } catch (err) {
    return handleApiError(err, "crm.history.get");
  }
}

