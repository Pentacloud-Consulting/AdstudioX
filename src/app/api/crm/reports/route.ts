import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  listHubSpotReports,
  listImportedCrmReports,
  listZohoReports,
  type CrmProvider,
  type CrmReportDescriptor,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const providerRaw = url.searchParams.get("provider")?.toLowerCase();

    if (!providerRaw) {
      const importedReports = await listImportedCrmReports(ctx.workspaceId);
      return NextResponse.json({
        ok: true,
        reports: [],
        importedReports,
      });
    }

    const provider: CrmProvider | null =
      providerRaw === "hubspot" || providerRaw === "zoho" ? providerRaw : null;
    if (!provider) {
      return NextResponse.json(
        { ok: false, error: "Invalid provider (expected hubspot or zoho)." },
        { status: 400 }
      );
    }

    const [liveReports, importedReports] = await Promise.all([
      provider === "hubspot"
        ? listHubSpotReports(ctx.workspaceId)
        : listZohoReports(ctx.workspaceId),
      listImportedCrmReports(ctx.workspaceId, provider),
    ]);

    const importedByReportId = new Map(
      importedReports.map((r) => [r.reportId, r])
    );

    const reports: CrmReportDescriptor[] = liveReports.map((report) => {
      const imp = importedByReportId.get(report.reportId);
      return {
        ...report,
        importedCount: imp?.importedCount ?? 0,
        lastImportedAt: imp?.lastSyncedAt ?? null,
      };
    });

    return NextResponse.json({
      ok: true,
      reports,
      importedReports,
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.get");
  }
}

