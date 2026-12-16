import { NextResponse } from "next/server";
import { recordLinkedInAuditEvent } from "@/Backend/lib/linkedin/audit";
import type { LinkedInAppKey } from "@/Backend/lib/linkedin/config";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

async function resolveAppKey(request: Request): Promise<LinkedInAppKey> {
  const url = new URL(request.url);
  const queryApp = url.searchParams.get("app")?.trim();
  if (
    queryApp === "community" ||
    queryApp === "ads" ||
    queryApp === "member"
  ) {
    return queryApp;
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as {
      appKey?: string;
    };
    if (
      body.appKey === "community" ||
      body.appKey === "ads" ||
      body.appKey === "member"
    ) {
      return body.appKey;
    }
  }

  return "ads";
}

async function handleDisconnect(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "disconnect");

    const appKey = await resolveAppKey(request);
    const result = await linkedInStore.deleteWorkspaceLinkedInData(
      workspaceId,
      appKey
    );
    await recordLinkedInAuditEvent({
      workspaceId,
      userId: ctx.userId,
      action: "disconnect",
      target: appKey,
      metadata: {
        deletedConnections: result.deletedConnections,
        deletedAccounts: result.deletedAccounts,
      },
    });

    return NextResponse.json({
      ok: true,
      appKey,
      ...result,
    });
  } catch (error) {
    return linkedInRouteError(error);
  }
}

export async function POST(request: Request) {
  return handleDisconnect(request);
}

export async function DELETE(request: Request) {
  return handleDisconnect(request);
}
