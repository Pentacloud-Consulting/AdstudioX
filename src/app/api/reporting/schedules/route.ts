import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  createScheduledReport,
  deleteScheduledReport,
  listScheduledReports,
} from "@/Backend/Reporting/export-reports.service";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  frequency: z.enum(["daily", "weekly", "monthly"]).default("weekly"),
  format: z.enum(["csv", "pdf"]).default("csv"),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30),
  recipients: z.array(z.string().email()).min(1).max(10),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const schedules = await listScheduledReports(ctx.workspaceId);
    return NextResponse.json({ ok: true, schedules });
  } catch (err) {
    return handleApiError(err, "reporting.schedules.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "Invalid schedule payload.",
        },
        { status: 400 }
      );
    }

    const schedule = await createScheduledReport(ctx.workspaceId, parsed.data);
    return NextResponse.json({ ok: true, schedule }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "reporting.schedules.post");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "id is required." }, { status: 400 });
    }
    const deleted = await deleteScheduledReport(ctx.workspaceId, id);
    return NextResponse.json({ ok: deleted });
  } catch (err) {
    return handleApiError(err, "reporting.schedules.delete");
  }
}

