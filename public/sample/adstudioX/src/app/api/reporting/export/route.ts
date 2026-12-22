import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import type { AnalyticsDays } from "@/Backend/LinkedIn/analytics";
import {
  buildCrossChannelReportCsv,
  buildCrossChannelReportHtml,
} from "@/Backend/Reporting/export-reports.service";
import { getUnifiedCrossPlatformReport } from "@/Backend/Reporting/unified-reporting.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const daysRaw = Number(url.searchParams.get("days") || "30");
    const days: AnalyticsDays = daysRaw === 7 || daysRaw === 90 ? daysRaw : 30;
    const format = url.searchParams.get("format")?.toLowerCase() === "html" ? "html" : "csv";

    const { report } = await getUnifiedCrossPlatformReport({
      workspaceId: ctx.workspaceId,
      clientId: ctx.workspaceId,
      days,
    });

    if (format === "html") {
      const html = buildCrossChannelReportHtml(report);
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    const csv = buildCrossChannelReportCsv(report);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="adstudiox-report-${days}d.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "reporting.export.get");
  }
}

