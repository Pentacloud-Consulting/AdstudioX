import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import { getUnifiedCrossPlatformReport } from "@/Backend/Reporting/unified-reporting.service";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";
import type { AnalyticsDays } from "@/Backend/lib/linkedin/analytics";

function parseDays(raw: string | null): AnalyticsDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

const exportBodySchema = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
  adAccountId: z.string().trim().min(1).optional(),
  exportToStorage: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const days = parseDays(url.searchParams.get("days"));
    const adAccountId = url.searchParams.get("adAccountId") || undefined;

    const result = await getUnifiedCrossPlatformReport({
      workspaceId: ctx.workspaceId,
      clientId: storageOrg?.email ?? ctx.email,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      days,
      adAccountId,
      exportToStorage: false,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "reporting.unified.get");
  }
}

export async function POST(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);

    const body = await request.json().catch(() => ({}));
    const parsed = exportBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid unified report request.",
        },
        { status: 400 }
      );
    }

    const result = await getUnifiedCrossPlatformReport({
      workspaceId: ctx.workspaceId,
      clientId: storageOrg?.email ?? ctx.email,
      storageOrgId: storageOrg?.orgId ?? ctx.workspaceId,
      days: parsed.data.days ?? 30,
      adAccountId: parsed.data.adAccountId,
      exportToStorage: parsed.data.exportToStorage ?? true,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "reporting.unified.export");
  }
}

