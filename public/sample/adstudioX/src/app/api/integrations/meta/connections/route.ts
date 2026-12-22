import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  getGraphVersionBadge,
  getWorkspaceMetaStatus,
  listWorkspaceConnections,
} from "@/Backend/Meta/oauth";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";
import { SocialPlatform } from "@/Backend/DB/models";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const platformParam = url.searchParams.get("platform");
    const platform: SocialPlatform | undefined =
      platformParam === "facebook" || platformParam === "instagram"
        ? platformParam
        : undefined;

    if (!isMongoConfigured()) {
      return NextResponse.json({
        workspace: { id: ctx.workspaceId, name: ctx.workspaceName },
        databaseConfigured: false,
        metaConfigured: false,
        metaConnected: false,
        graphVersion: getGraphVersionBadge(),
        igLoginFlow: "facebook_login",
        connections: [],
      });
    }

    const origin = getRequestOrigin(request);
    const [status, connections] = await Promise.all([
      getWorkspaceMetaStatus(ctx.workspaceId, origin),
      listWorkspaceConnections(ctx.workspaceId, platform),
    ]);

    return NextResponse.json({
      workspace: { id: ctx.workspaceId, name: ctx.workspaceName },
      databaseConfigured: true,
      metaConfigured: status.appConfigured,
      metaConnected: status.metaConnected,
      graphVersion: status.graphVersion,
      igLoginFlow: status.igLoginFlow,
      connections,
    });
  } catch (err) {
    return handleApiError(err, "meta.connections.list");
  }
}
