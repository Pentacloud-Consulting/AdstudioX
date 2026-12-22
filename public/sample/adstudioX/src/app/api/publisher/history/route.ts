import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { listWorkspacePublishingHistory } from "@/Backend/Publisher/draftsAndHistory";
import { handleApiError } from "@/Backend/Meta/httpError";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json({ batches: [], databaseConfigured: false });
    }
    const batches = await listWorkspacePublishingHistory(ctx.workspaceId);
    return NextResponse.json({ batches, databaseConfigured: true });
  } catch (err) {
    return handleApiError(err, "publisher.history.list");
  }
}

