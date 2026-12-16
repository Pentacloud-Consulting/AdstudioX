import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  getWorkspaceStorageSummary,
  type StorageSummaryDays,
} from "@/Backend/Storage/core";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

function parseDays(raw: string | null): StorageSummaryDays {
  if (raw === "7") return 7;
  if (raw === "90") return 90;
  return 30;
}

export async function GET(request: Request) {
  try {
    const [ctx, storageOrg] = await Promise.all([
      requireWorkspaceSession(),
      getAuthenticatedStorageOrg(),
    ]);
    const url = new URL(request.url);
    const days = parseDays(url.searchParams.get("days"));

    const summary = await getWorkspaceStorageSummary({
      workspaceId: ctx.workspaceId,
      orgId: storageOrg?.orgId ?? ctx.workspaceId,
      days,
    });

    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return handleApiError(err, "storage.summary.get");
  }
}

