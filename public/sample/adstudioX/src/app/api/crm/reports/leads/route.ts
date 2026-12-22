import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  deleteImportedCrmReport,
  getImportedCrmReportDetails,
  listCrmImportHistory,
  listImportedCrmReports,
  updateImportedReportColumns,
  type CrmSyncSource,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const sourceEnum = z.enum(["hubspot", "zoho", "zapier", "csv"]);

const updateColumnsSchema = z.object({
  provider: sourceEnum,
  reportId: z.string().trim().min(1),
  selectedColumns: z.array(z.string().trim().min(1)).min(1),
});

const deleteSchema = z.object({
  provider: sourceEnum,
  reportId: z.string().trim().min(1),
});

function parseSource(raw: string | null): CrmSyncSource | null {
  if (
    raw === "hubspot" ||
    raw === "zoho" ||
    raw === "zapier" ||
    raw === "csv"
  ) {
    return raw;
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const providerRaw = url.searchParams.get("provider")?.toLowerCase() ?? null;
    const reportId = url.searchParams.get("reportId")?.trim() || "";
    const provider = parseSource(providerRaw);

    if (!reportId) {
      const [importedReports, importHistory] = await Promise.all([
        listImportedCrmReports(ctx.workspaceId, provider ?? undefined),
        listCrmImportHistory(ctx.workspaceId, 30),
      ]);
      return NextResponse.json({
        ok: true,
        importedReports,
        importHistory,
      });
    }

    if (reportId !== "ALL" && !provider) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: "provider is required (hubspot, zoho, zapier, or csv).",
        },
        { status: 400 }
      );
    }

    const search = url.searchParams.get("search") ?? undefined;
    const page = Number(url.searchParams.get("page") ?? "1") || 1;
    const pageSize = Number(url.searchParams.get("pageSize") ?? "50") || 50;

    const details = await getImportedCrmReportDetails({
      workspaceId: ctx.workspaceId,
      provider: provider ?? undefined,
      reportId,
      search,
      page,
      pageSize,
    });

    if (!details) {
      return NextResponse.json(
        { ok: false, code: "invalid_request", error: "Imported report not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      ...details,
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.leads.get");
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = updateColumnsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error:
            parsed.error.issues[0]?.message ||
            "Select at least one CRM field to display.",
        },
        { status: 400 }
      );
    }

    const report = await updateImportedReportColumns({
      workspaceId: ctx.workspaceId,
      provider: parsed.data.provider,
      reportId: parsed.data.reportId,
      selectedColumns: parsed.data.selectedColumns,
    });

    return NextResponse.json({ ok: true, report });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.leads.patch");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const parsed = deleteSchema.safeParse({
      provider: body?.provider ?? url.searchParams.get("provider"),
      reportId: body?.reportId ?? url.searchParams.get("reportId"),
    });
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: "provider and reportId are required.",
        },
        { status: 400 }
      );
    }

    const deleted = await deleteImportedCrmReport({
      workspaceId: ctx.workspaceId,
      provider: parsed.data.provider,
      reportId: parsed.data.reportId,
    });

    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return handleApiError(err, "crm.reports.leads.delete");
  }
}

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      code: "invalid_request",
      error:
        "Direct Meta / Ad Audience syncing from Imported Leads is deferred to a later phase. Leads remain stored safely in your workspace database.",
    },
    { status: 400 }
  );
}
