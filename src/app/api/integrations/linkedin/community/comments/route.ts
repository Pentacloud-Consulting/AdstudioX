import { NextResponse } from "next/server";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import { linkedInRouteError } from "@/Backend/lib/linkedin/route-utils";
import {
  createPostCommentForClient,
  deletePostCommentForClient,
  getPostCommentsForClient,
  LinkedInCommunityError,
  updatePostCommentForClient,
} from "@/Backend/lib/linkedin/community";

function handleError(err: unknown, op: string) {
  if (err instanceof LinkedInCommunityError) {
    return NextResponse.json(
      { ok: false, code: err.code, error: err.message },
      { status: err.status }
    );
  }
  const safeMsg = err instanceof Error ? err.message : "unknown_error";
  console.error(`[linkedin-community] Unexpected error in ${op}:`, safeMsg);
  return NextResponse.json(
    {
      ok: false,
      code: "linkedin_rejected",
      error: `LinkedIn ${op} failed: ${safeMsg}`,
    },
    { status: 500 }
  );
}

export async function GET(request: Request) {
  let clientId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "view_analytics");
    clientId = workspaceId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
  const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";

  if (!organizationId || !postUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId and postUrn query parameters are required.",
      },
      { status: 400 }
    );
  }

  const startParam = Number.parseInt(url.searchParams.get("start") ?? "0", 10);
  const countParam = Number.parseInt(
    url.searchParams.get("count") ?? "20",
    10
  );

  try {
    const result = await getPostCommentsForClient({
      clientId,
      organizationId,
      postUrn,
      start: Number.isFinite(startParam) ? startParam : 0,
      count: Number.isFinite(countParam) ? countParam : 20,
      resolveAuthorNames: true,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleError(err, "comments GET");
  }
}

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
    postUrn?: unknown;
    text?: unknown;
    parentCommentUrn?: unknown;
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
  const postUrn = typeof body.postUrn === "string" ? body.postUrn.trim() : "";
  const text = typeof body.text === "string" ? body.text : "";
  const parentCommentUrn =
    typeof body.parentCommentUrn === "string"
      ? body.parentCommentUrn.trim()
      : undefined;

  if (!organizationId || !postUrn || !text.trim()) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId, postUrn, and text are required.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await createPostCommentForClient({
      clientId,
      organizationId,
      postUrn,
      text,
      parentCommentUrn,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleError(err, "comments POST");
  }
}

export async function PATCH(request: Request) {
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
    postUrn?: unknown;
    commentId?: unknown;
    text?: unknown;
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
  const postUrn = typeof body.postUrn === "string" ? body.postUrn.trim() : "";
  const commentId =
    typeof body.commentId === "string" ? body.commentId.trim() : "";
  const text = typeof body.text === "string" ? body.text : "";

  if (!organizationId || !postUrn || !commentId || !text.trim()) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId, postUrn, commentId, and text are required.",
      },
      { status: 400 }
    );
  }

  try {
    await updatePostCommentForClient({
      clientId,
      organizationId,
      postUrn,
      commentId,
      text,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleError(err, "comments PATCH");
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
  const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";
  const commentId = url.searchParams.get("commentId")?.trim() ?? "";

  if (!organizationId || !postUrn || !commentId) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error:
          "organizationId, postUrn, and commentId query parameters are required.",
      },
      { status: 400 }
    );
  }

  try {
    await deletePostCommentForClient({
      clientId,
      organizationId,
      postUrn,
      commentId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleError(err, "comments DELETE");
  }
}
