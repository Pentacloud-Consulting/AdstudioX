import { NextResponse } from "next/server";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import {
  createReactionForClient,
  deleteReactionForClient,
  LinkedInCommunityError,
} from "@/Backend/lib/linkedin/community";

export async function POST(request: Request) {
  let clientId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "comment");
    clientId = workspaceId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  let body: {
    organizationId?: unknown;
    targetUrn?: unknown;
    reactionType?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, code: "invalid_request", error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const organizationId =
    typeof body.organizationId === "string" ||
    typeof body.organizationId === "number"
      ? String(body.organizationId).trim()
      : "";
  const targetUrn =
    typeof body.targetUrn === "string" ? body.targetUrn.trim() : "";
  const reactionType =
    typeof body.reactionType === "string" && body.reactionType.trim()
      ? body.reactionType.trim()
      : "LIKE";

  if (!organizationId || !targetUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId and targetUrn are required.",
      },
      { status: 400 }
    );
  }

  try {
    await createReactionForClient({
      clientId,
      organizationId,
      targetUrn,
      reactionType,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof LinkedInCommunityError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    const safeMsg = err instanceof Error ? err.message : "unknown_error";
    console.error("[linkedin-community] Unexpected error in reactions POST:", safeMsg);
    return NextResponse.json(
      {
        ok: false,
        code: "linkedin_rejected",
        error: `Failed to add reaction: ${safeMsg}`,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  let clientId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "comment");
    clientId = workspaceId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
  const targetUrn = url.searchParams.get("targetUrn")?.trim() ?? "";
  if (!organizationId || !targetUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId and targetUrn query parameters are required.",
      },
      { status: 400 }
    );
  }

  try {
    await deleteReactionForClient({
      clientId,
      organizationId,
      targetUrn,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof LinkedInCommunityError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    const safeMsg = err instanceof Error ? err.message : "unknown_error";
    console.error("[linkedin-community] Unexpected error in reactions DELETE:", safeMsg);
    return NextResponse.json(
      {
        ok: false,
        code: "linkedin_rejected",
        error: `Failed to remove reaction: ${safeMsg}`,
      },
      { status: 500 }
    );
  }
}
