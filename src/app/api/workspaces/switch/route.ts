import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import {
  requireWorkspaceSession,
  UnauthorizedError,
  ForbiddenError,
} from "@/Backend/Auth/workspaceSession";
import { getCollections } from "@/Backend/DB/models";
import {
  createAdminSessionToken,
  SESSION_COOKIE_NAME,
} from "@/Backend/Sign/Login Backend";
import { isMongoConfigured } from "@/Backend/DB/mongodb";

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json(
        { error: "MongoDB must be configured to switch workspaces." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as { workspaceId?: string };
    const workspaceId = body.workspaceId?.trim();
    if (!workspaceId || !ObjectId.isValid(workspaceId)) {
      return NextResponse.json(
        { error: "Valid workspaceId is required." },
        { status: 400 }
      );
    }

    const { workspaceMembers, workspaces } = await getCollections();
    const membership = await workspaceMembers.findOne({
      userId: new ObjectId(ctx.userId),
      workspaceId: new ObjectId(workspaceId),
    });

    if (!membership) {
      return NextResponse.json(
        { error: "Forbidden: you are not a member of that workspace." },
        { status: 403 }
      );
    }

    const workspace = await workspaces.findOne({ _id: membership.workspaceId });
    if (!workspace) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 }
      );
    }

    const token = createAdminSessionToken({
      email: ctx.email,
      userId: ctx.userId,
      workspaceId: workspace._id!.toHexString(),
      role: membership.role,
      name: ctx.name,
      company: workspace.name,
    });

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const response = NextResponse.json({
      ok: true,
      workspace: {
        id: workspace._id!.toHexString(),
        name: workspace.name,
        slug: workspace.slug,
        role: membership.role,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
    });

    return response;
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to switch workspace." },
      { status: 500 }
    );
  }
}

