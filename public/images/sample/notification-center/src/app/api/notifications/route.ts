import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { isPlatformMongoConfigured } from "@/Backend/DB/mongodb";
import { handleApiError } from "@/Backend/Meta/httpError";
import { getNotificationFeed } from "@/Backend/Notifications/feed";
import {
  markAllNotificationsRead,
  markNotificationsRead,
} from "@/Backend/Notifications/store";
import { syncNotifications } from "@/Backend/Notifications/sync";

const MAX_IDS_PER_REQUEST = 100;
const MAX_ID_LENGTH = 400;

function isReady(workspaceId: string): boolean {
  return isPlatformMongoConfigured() && ObjectId.isValid(workspaceId);
}

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isReady(ctx.workspaceId)) {
      return NextResponse.json({
        ok: true,
        items: [],
        unreadCount: 0,
        channels: [],
        warnings: [],
      });
    }
    return NextResponse.json({ ok: true, ...(await getNotificationFeed(ctx)) });
  } catch (err) {
    return handleApiError(err, "notifications.list");
  }
}

/** Body: { action: "sync", force? } | { action: "read", ids } | { action: "read_all" } */
export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isReady(ctx.workspaceId)) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }

    const body = ((await request.json().catch(() => null)) ?? {}) as {
      action?: unknown;
      ids?: unknown;
      force?: unknown;
    };

    if (body.action === "sync") {
      const result = await syncNotifications(ctx.workspaceId, {
        force: body.force === true,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === "read_all") {
      await markAllNotificationsRead(ctx.workspaceId, ctx.userId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "read") {
      const ids = Array.isArray(body.ids)
        ? body.ids.filter(
            (id): id is string =>
              typeof id === "string" &&
              id.length > 0 &&
              id.length <= MAX_ID_LENGTH
          )
        : [];
      if (ids.length === 0 || ids.length > MAX_IDS_PER_REQUEST) {
        return NextResponse.json(
          { error: `Send between 1 and ${MAX_IDS_PER_REQUEST} notification ids.` },
          { status: 400 }
        );
      }
      await markNotificationsRead(ctx.workspaceId, ctx.userId, ids);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return handleApiError(err, "notifications.update");
  }
}
