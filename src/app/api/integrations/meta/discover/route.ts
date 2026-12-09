import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { discoverWorkspaceMetaAccounts } from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";
import { SocialPlatform } from "@/Backend/DB/models";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const platformParam = new URL(request.url).searchParams.get("platform");
    if (platformParam !== "facebook" && platformParam !== "instagram") {
      return NextResponse.json(
        { error: "Valid platform ('facebook' or 'instagram') is required." },
        { status: 400 }
      );
    }

    const accounts = await discoverWorkspaceMetaAccounts({
      workspaceId: ctx.workspaceId,
      platform: platformParam as SocialPlatform,
    });

    return NextResponse.json({ accounts });
  } catch (err) {
    return handleApiError(err, "meta.discover");
  }
}

