import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import {
  buildWorkspaceRedirectUris,
  getGraphVersionBadge,
  getWorkspaceMetaStatus,
} from "@/Backend/Meta/oauth";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const origin = getRequestOrigin(request);

    if (!isMongoConfigured()) {
      return NextResponse.json({
        workspace: { id: ctx.workspaceId, name: ctx.workspaceName },
        databaseConfigured: false,
        graphVersion: getGraphVersionBadge(),
        appConfigured: false,
        maskedAppId: null,
        fbLoginConfigId: null,
        igLoginFlow: "facebook_login",
        hasIgAppConfig: false,
        maskedIgAppId: null,
        redirectUris: buildWorkspaceRedirectUris(origin),
        metaConnected: false,
        metaAccount: null,
        facebookCount: 0,
        instagramCount: 0,
      });
    }

    const status = await getWorkspaceMetaStatus(ctx.workspaceId, origin);
    return NextResponse.json({
      workspace: { id: ctx.workspaceId, name: ctx.workspaceName },
      ...status,
    });
  } catch (err) {
    return handleApiError(err, "meta.status.get");
  }
}

