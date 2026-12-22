import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  exportImportedReportCsv,
  type CrmSyncSource,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const providerRaw = url.searchParams.get("provider")?.toLowerCase() ?? null;
    const reportId = url.searchParams.get("reportId")?.trim() || "";
    const provider: CrmSyncSource | null =
      providerRaw === "hubspot" ||
      providerRaw === "zoho" ||
      providerRaw === "zapier" ||
      providerRaw === "csv"
        ? providerRaw
        : null;

    if (!reportId || (reportId !== "ALL" && !provider)) {
      return NextResponse.json(
        { ok: false, error: "reportId (and provider for specific reports) are required." },
        { status: 400 }
      );
    }

    const { filename, csv } = await exportImportedReportCsv({
      workspaceId: ctx.workspaceId,
      provider: provider ?? undefined,
      reportId,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.export.get");
  }
}
