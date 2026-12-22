import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { connectSelectedWorkspaceAccounts } from "@/Backend/Meta/oauth";
import { handleApiError } from "@/Backend/Meta/httpError";
import { SocialPlatform } from "@/Backend/DB/models";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = (await request.json()) as {
      platform?: SocialPlatform;
      selectedAccountIds?: string[];
    };

    if (body.platform !== "facebook" && body.platform !== "instagram") {
      return NextResponse.json(
        { error: "platform must be 'facebook' or 'instagram'." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.selectedAccountIds)) {
      return NextResponse.json(
        { error: "selectedAccountIds array is required." },
        { status: 400 }
      );
    }

    const connections = await connectSelectedWorkspaceAccounts({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      platform: body.platform,
      selectedAccountIds: body.selectedAccountIds,
    });

    return NextResponse.json({ ok: true, connections });
  } catch (err) {
    return handleApiError(err, "meta.accounts.select");
  }
}

