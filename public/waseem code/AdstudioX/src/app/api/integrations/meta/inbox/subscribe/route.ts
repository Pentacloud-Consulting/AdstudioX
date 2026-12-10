import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  getMetaWebhookVerifyToken,
  getPublicAppOrigin,
} from "@/Backend/Config/env";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { getRequestOrigin, handleApiError } from "@/Backend/Meta/httpError";
import { subscribeWorkspaceWebhooks } from "@/Backend/Meta/inbox";

export async function GET(request: Request) {
  try {
    await requireWorkspaceSession();
    const origin = getPublicAppOrigin(getRequestOrigin(request));
    return NextResponse.json({
      callbackUrl: `${origin}/api/webhooks/meta`,
      verifyToken: getMetaWebhookVerifyToken(),
      recommendedFields: {
        page: ["feed", "messages", "messaging_postbacks"],
        instagram: ["comments", "messages"],
      },
    });
  } catch (err) {
    return handleApiError(err, "meta.inbox.subscribe.info");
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

    const origin = getPublicAppOrigin(getRequestOrigin(request));
    const result = await subscribeWorkspaceWebhooks(ctx.workspaceId);

    return NextResponse.json({
      ok: true,
      subscribedCount: result.subscribedCount,
      errors: result.errors,
      callbackUrl: `${origin}/api/webhooks/meta`,
      verifyToken: getMetaWebhookVerifyToken(),
    });
  } catch (err) {
    return handleApiError(err, "meta.inbox.subscribe");
  }
}

