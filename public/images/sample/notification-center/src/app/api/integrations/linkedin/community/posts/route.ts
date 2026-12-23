import { NextResponse } from "next/server";
import {
  persistLinkedInPostChangeToClientStorage,
  persistLinkedInPostToClientStorage,
} from "@/Backend/LinkedIn/client-storage";
import { requireLinkedInContext } from "@/Backend/LinkedIn/context";
import { assertCan } from "@/Backend/LinkedIn/policy";
import { linkedInRouteError } from "@/Backend/LinkedIn/route-utils";
import {
  type ArticleShareInput,
  createMemberPostForClient,
  createOrganizationPostForClient,
  deleteMemberPostForClient,
  deleteOrganizationPostForClient,
  LinkedInCommunityError,
  listOrganizationPostsForClient,
  type PollDuration,
  type PollShareInput,
  setPostCommentsStateForClient,
  updateMemberPostForClient,
  updateOrganizationPostForClient,
} from "@/Backend/LinkedIn/community";
import { notifyLinkedInPostPublished } from "@/Backend/Notifications/sync";

function handleCommunityRouteError(err: unknown, op: string) {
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
  const authorUrn = url.searchParams.get("authorUrn")?.trim() ?? "";
  if (authorUrn.startsWith("urn:li:person:")) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error:
          "Listing personal profile posts requires LinkedIn's restricted r_member_social permission and is not supported.",
      },
      { status: 400 }
    );
  }
  const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
  if (!organizationId) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId query parameter is required.",
      },
      { status: 400 }
    );
  }

  const start = Number.parseInt(url.searchParams.get("start") ?? "0", 10);
  const count = Number.parseInt(url.searchParams.get("count") ?? "10", 10);

  try {
    const result = await listOrganizationPostsForClient({
      clientId,
      organizationId,
      start: Number.isFinite(start) ? start : 0,
      count: Number.isFinite(count) ? count : 10,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleCommunityRouteError(err, "posts GET");
  }
}

export async function POST(request: Request) {
  let clientId: string;
  let userId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "publish");
    clientId = workspaceId;
    userId = ctx.userId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  let organizationId = "";
  let authorUrn = "";
  let commentary = "";
  let asDraft = true;
  const images: Array<{ mimeType: string; bytes: Uint8Array }> = [];
  let article: ArticleShareInput | null = null;
  let poll: PollShareInput | null = null;
  let reshareParentUrn = "";
  let isReshareDisabledByAuthor = false;

  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      organizationId = String(form.get("organizationId") ?? "").trim();
      authorUrn = String(form.get("authorUrn") ?? "").trim();
      commentary = String(form.get("commentary") ?? "");
      const draftRaw = form.get("asDraft");
      asDraft = draftRaw === null ? true : String(draftRaw) !== "false";
      isReshareDisabledByAuthor =
        String(form.get("isReshareDisabledByAuthor") ?? "") === "true";

      const singleFile = form.get("image");
      if (singleFile instanceof File && singleFile.size > 0) {
        images.push({
          mimeType: singleFile.type,
          bytes: new Uint8Array(await singleFile.arrayBuffer()),
        });
      }
      for (const entry of form.getAll("images")) {
        if (entry instanceof File && entry.size > 0) {
          images.push({
            mimeType: entry.type,
            bytes: new Uint8Array(await entry.arrayBuffer()),
          });
        }
      }

      const articleSource = String(form.get("articleSource") ?? "").trim();
      if (articleSource) {
        article = {
          source: articleSource,
          title: String(form.get("articleTitle") ?? "").trim() || undefined,
          description:
            String(form.get("articleDescription") ?? "").trim() || undefined,
        };
      }

      const pollQuestion = String(form.get("pollQuestion") ?? "").trim();
      if (pollQuestion) {
        const pollOptionsRaw = String(form.get("pollOptions") ?? "");
        const options = pollOptionsRaw
          .split(/\r?\n|,/)
          .map((s) => s.trim())
          .filter(Boolean);
        const duration =
          (String(form.get("pollDuration") ?? "SEVEN_DAYS").trim() as PollDuration) ||
          "SEVEN_DAYS";
        poll = { question: pollQuestion, options, duration };
      }
    } else {
      const body = (await request.json()) as {
        organizationId?: unknown;
        authorUrn?: unknown;
        commentary?: unknown;
        asDraft?: unknown;
        article?: ArticleShareInput;
        poll?: PollShareInput;
        reshareParentUrn?: unknown;
        isReshareDisabledByAuthor?: unknown;
      };
      organizationId =
        typeof body.organizationId === "string" ||
        typeof body.organizationId === "number"
          ? String(body.organizationId).trim()
          : "";
      authorUrn =
        typeof body.authorUrn === "string" ? body.authorUrn.trim() : "";
      commentary = typeof body.commentary === "string" ? body.commentary : "";
      asDraft = typeof body.asDraft === "boolean" ? body.asDraft : true;
      article = body.article ?? null;
      poll = body.poll ?? null;
      reshareParentUrn =
        typeof body.reshareParentUrn === "string"
          ? body.reshareParentUrn.trim()
          : "";
      isReshareDisabledByAuthor = Boolean(body.isReshareDisabledByAuthor);
    }
  } catch {
    return NextResponse.json(
      { ok: false, code: "invalid_request", error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const isMemberPost = authorUrn.startsWith("urn:li:person:");
  if (!isMemberPost && !organizationId) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId or authorUrn is required.",
      },
      { status: 400 }
    );
  }

  try {
    const result = isMemberPost
      ? await createMemberPostForClient({
          clientId,
          authorUrn,
          commentary,
          asDraft,
          images,
          article,
          poll,
        })
      : await createOrganizationPostForClient({
          clientId,
          organizationId,
          commentary,
          asDraft,
          images,
          article,
          poll,
          reshareParentUrn: reshareParentUrn || null,
          isReshareDisabledByAuthor,
        });
    await persistLinkedInPostToClientStorage({
      workspaceId: clientId,
      userId,
      postUrn: result.postUrn,
      organizationId: isMemberPost ? undefined : organizationId,
      authorUrn: isMemberPost ? authorUrn : undefined,
      commentary,
      asDraft,
      mediaType:
        images.length > 0
          ? "image"
          : article
            ? "article"
            : poll
              ? "poll"
              : reshareParentUrn
                ? "reshare"
                : "text",
      mediaRefs: article?.source ? [article.source] : [],
      status: asDraft ? "draft" : "published",
    });
    if (!asDraft && !isMemberPost) {
      await notifyLinkedInPostPublished({
        workspaceId: clientId,
        organizationId,
        postUrn: result.postUrn,
        text: commentary,
      });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleCommunityRouteError(err, "posts POST");
  }
}

export async function PATCH(request: Request) {
  let clientId: string;
  let userId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "publish");
    clientId = workspaceId;
    userId = ctx.userId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  let body: {
    organizationId?: unknown;
    authorUrn?: unknown;
    postUrn?: unknown;
    commentary?: unknown;
    lifecycleState?: unknown;
    commentsState?: unknown;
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
  const authorUrn =
    typeof body.authorUrn === "string" ? body.authorUrn.trim() : "";
  const isMemberPost = authorUrn.startsWith("urn:li:person:");
  const postUrn = typeof body.postUrn === "string" ? body.postUrn.trim() : "";
  if ((!isMemberPost && !organizationId) || !postUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId (or authorUrn) and postUrn are required.",
      },
      { status: 400 }
    );
  }

  try {
    if (
      !isMemberPost &&
      (body.commentsState === "OPEN" || body.commentsState === "CLOSED")
    ) {
      await setPostCommentsStateForClient({
        clientId,
        organizationId,
        postUrn,
        commentsState: body.commentsState,
      });
    } else if (isMemberPost) {
      await updateMemberPostForClient({
        clientId,
        authorUrn,
        postUrn,
        commentary:
          typeof body.commentary === "string" ? body.commentary : undefined,
        lifecycleState:
          body.lifecycleState === "PUBLISHED" ? "PUBLISHED" : undefined,
      });
    } else {
      await updateOrganizationPostForClient({
        clientId,
        organizationId,
        postUrn,
        commentary:
          typeof body.commentary === "string" ? body.commentary : undefined,
        lifecycleState:
          body.lifecycleState === "PUBLISHED" ? "PUBLISHED" : undefined,
      });
    }

    // Comments on/off is not a change to the post itself, so it is not stored.
    const isCommentsToggle =
      !isMemberPost &&
      (body.commentsState === "OPEN" || body.commentsState === "CLOSED");
    if (!isCommentsToggle) {
      const newText =
        typeof body.commentary === "string" ? body.commentary : null;
      await persistLinkedInPostChangeToClientStorage({
        workspaceId: clientId,
        userId,
        postUrn,
        organizationId: isMemberPost ? undefined : organizationId,
        authorUrn: isMemberPost ? authorUrn : undefined,
        event: body.lifecycleState === "PUBLISHED" ? "published" : "edited",
        commentary: newText,
      });
      if (!isMemberPost && body.lifecycleState === "PUBLISHED") {
        await notifyLinkedInPostPublished({
          workspaceId: clientId,
          organizationId,
          postUrn,
          text: newText ?? "",
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleCommunityRouteError(err, "posts PATCH");
  }
}

export async function DELETE(request: Request) {
  let clientId: string;
  let userId: string;
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "publish");
    clientId = workspaceId;
    userId = ctx.userId;
  } catch (err) {
    return linkedInRouteError(err);
  }

  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
  const authorUrn = url.searchParams.get("authorUrn")?.trim() ?? "";
  const isMemberPost = authorUrn.startsWith("urn:li:person:");
  const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";
  if ((!isMemberPost && !organizationId) || !postUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId (or authorUrn) and postUrn query parameters are required.",
      },
      { status: 400 }
    );
  }

  try {
    if (isMemberPost) {
      await deleteMemberPostForClient({
        clientId,
        authorUrn,
        postUrn,
      });
    } else {
      await deleteOrganizationPostForClient({
        clientId,
        organizationId,
        postUrn,
      });
    }
    await persistLinkedInPostChangeToClientStorage({
      workspaceId: clientId,
      userId,
      postUrn,
      organizationId: isMemberPost ? undefined : organizationId,
      authorUrn: isMemberPost ? authorUrn : undefined,
      event: "deleted",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleCommunityRouteError(err, "posts DELETE");
  }
}
