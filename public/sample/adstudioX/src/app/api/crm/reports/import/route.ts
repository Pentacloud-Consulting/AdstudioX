import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  CrmServiceError,
  importCrmReportToWorkspace,
  importCsvLeadsToWorkspace,
} from "@/Backend/CRM";
import { handleApiError } from "@/Backend/Meta/httpError";

const crmReportImportSchema = z.object({
  sourceKind: z.literal("crm_report").optional(),
  provider: z.enum(["hubspot", "zoho"]),
  reportId: z.string().trim().min(1, "reportId is required."),
  reportName: z.string().trim().optional(),
  reportType: z
    .enum(["owner_rep", "list", "custom_view", "crm_report", "all"])
    .optional(),
  selectedColumns: z.array(z.string().trim().min(1)).optional(),
});

const csvImportSchema = z.object({
  sourceKind: z.literal("csv_file"),
  filename: z.string().trim().min(1, "filename is required."),
  csvText: z.string().min(1, "CSV file content is empty."),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));

    if (body?.sourceKind === "csv_file") {
      const csvParsed = csvImportSchema.safeParse(body);
      if (!csvParsed.success) {
        return NextResponse.json(
          {
            ok: false,
            code: "invalid_request",
            error:
              csvParsed.error.issues[0]?.message || "Invalid CSV import payload.",
          },
          { status: 400 }
        );
      }

      const res = await importCsvLeadsToWorkspace({
        workspaceId: ctx.workspaceId,
        filename: csvParsed.data.filename,
        csvText: csvParsed.data.csvText,
      });

      return NextResponse.json({
        ok: true,
        report: res.report,
        leadsPreview: res.leadsPreview,
        historyEntry: res.historyEntry,
      });
    }

    const parsed = crmReportImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: parsed.error.issues[0]?.message || "Invalid import payload.",
        },
        { status: 400 }
      );
    }

    const res = await importCrmReportToWorkspace({
      workspaceId: ctx.workspaceId,
      provider: parsed.data.provider,
      reportId: parsed.data.reportId,
      reportName: parsed.data.reportName,
      reportType: parsed.data.reportType,
      selectedColumns: parsed.data.selectedColumns,
    });

    return NextResponse.json({
      ok: true,
      report: res.report,
      leadsPreview: res.leadsPreview,
      historyEntry: res.historyEntry,
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return handleApiError(err, "crm.reports.import.post");
  }
}
