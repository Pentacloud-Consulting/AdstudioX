import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { InboxChannelType } from "@/Backend/DB/models";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  InboxFilterBucket,
  listWorkspaceInbox,
  syncWorkspaceInbox,
} from "@/Backend/Meta/inbox";

const VALID_FILTERS: InboxFilterBucket[] = [
  "all",
  "ig_comments",
  "fb_comments",
  "ig_dms",
  "fb_messages",
];

const VALID_DATE_RANGES = ["all", "today", "7d", "30d"] as const;
type DateRangeParam = (typeof VALID_DATE_RANGES)[number];

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json({
        databaseConfigured: false,
        threads: [],
        counts: {
          all: 0,
          igComments: 0,
          fbComments: 0,
          igDms: 0,
          fbMessages: 0,
          totalUnread: 0,
        },
        warnings: [],
        syncedNewCount: 0,
      });
    }

    const url = new URL(request.url);
    const filterParam = url.searchParams.get("filter") || "all";
    const filter: InboxFilterBucket = VALID_FILTERS.includes(
      filterParam as InboxFilterBucket
    )
      ? (filterParam as InboxFilterBucket)
      : "all";

    const connectionId = url.searchParams.get("connectionId") || undefined;
    const unreadOnlyParam = url.searchParams.get("unreadOnly");
    const unreadOnly = unreadOnlyParam === "1" || unreadOnlyParam === "true";

    const dateRangeParam = url.searchParams.get("dateRange") || "all";
    const dateRange: DateRangeParam = VALID_DATE_RANGES.includes(
      dateRangeParam as DateRangeParam
    )
      ? (dateRangeParam as DateRangeParam)
      : "all";

    const search = url.searchParams.get("search") || undefined;
    const shouldSync =
      url.searchParams.get("sync") === "1" ||
      url.searchParams.get("sync") === "true";

    let warnings: string[] = [];
    let syncedNewCount = 0;

    if (shouldSync) {
      const syncResult = await syncWorkspaceInbox({
        workspaceId: ctx.workspaceId,
        connectionId,
      });
      warnings = syncResult.warnings;
      syncedNewCount = syncResult.newItemsCount;
    }

    const inboxData = await listWorkspaceInbox({
      workspaceId: ctx.workspaceId,
      filter,
      connectionId,
      unreadOnly,
      dateRange,
      search,
    });

    return NextResponse.json({
      databaseConfigured: true,
      threads: inboxData.threads,
      counts: inboxData.counts,
      warnings,
      syncedNewCount,
    });
  } catch (err) {
    return handleApiError(err, "meta.inbox.list");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      connectionId?: string;
      channelType?: InboxChannelType;
    };

    const syncResult = await syncWorkspaceInbox({
      workspaceId: ctx.workspaceId,
      connectionId: body.connectionId || undefined,
      channelType:
        body.channelType === "comment" || body.channelType === "dm"
          ? body.channelType
          : undefined,
    });

    return NextResponse.json({
      ok: true,
      newItemsCount: syncResult.newItemsCount,
      warnings: syncResult.warnings,
    });
  } catch (err) {
    return handleApiError(err, "meta.inbox.sync");
  }
}

