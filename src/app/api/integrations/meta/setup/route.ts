import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  deleteWorkspaceMetaAppConfig,
  saveWorkspaceMetaAppConfig,
} from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";
import { InstagramLoginFlow } from "@/Backend/Config/env";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      appId?: string;
      appSecret?: string;
      fbLoginConfigId?: string;
      igLoginFlow?: InstagramLoginFlow;
      igAppId?: string;
      igAppSecret?: string;
    };

    const result = await saveWorkspaceMetaAppConfig({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      appId: body.appId ?? "",
      appSecret: body.appSecret,
      fbLoginConfigId: body.fbLoginConfigId,
      igLoginFlow: body.igLoginFlow,
      igAppId: body.igAppId,
      igAppSecret: body.igAppSecret,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err, "meta.setup.post");
  }
}

export async function DELETE() {
  try {
    const ctx = await requireWorkspaceSession();
    await deleteWorkspaceMetaAppConfig(ctx.workspaceId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "meta.setup.delete");
  }
}

