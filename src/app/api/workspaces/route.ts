import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import {
  requireWorkspaceSession,
  UnauthorizedError,
  ForbiddenError,
} from "@/Backend/Auth/workspaceSession";
import { getCollections } from "@/Backend/DB/models";
import {
  DatabaseConfigurationError,
  isMongoConfigured,
} from "@/Backend/DB/mongodb";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();

    if (!isMongoConfigured()) {
      return NextResponse.json({
        activeWorkspaceId: ctx.workspaceId,
        workspaces: [
          {
            id: ctx.workspaceId,
            name: ctx.workspaceName,
            slug: ctx.workspaceSlug,
            role: ctx.role,
          },
        ],
      });
    }

    const { workspaceMembers, workspaces } = await getCollections();
    const userObjId = new ObjectId(ctx.userId);
    const memberships = await workspaceMembers
      .find({ userId: userObjId })
      .toArray();
    const wsIds = memberships.map((m) => m.workspaceId);
    const wsDocs = await workspaces.find({ _id: { $in: wsIds } }).toArray();
    const wsMap = new Map(wsDocs.map((w) => [w._id!.toHexString(), w]));

    const list = memberships
      .map((m) => {
        const ws = wsMap.get(m.workspaceId.toHexString());
        if (!ws || !ws._id) return null;
        return {
          id: ws._id.toHexString(),
          name: ws.name,
          slug: ws.slug,
          role: m.role,
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      activeWorkspaceId: ctx.workspaceId,
      workspaces: list,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof DatabaseConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: "Failed to load workspaces." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    if (!isMongoConfigured()) {
      return NextResponse.json(
        { error: "MongoDB must be configured to create workspaces." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as { name?: string };
    const name = body.name?.trim();
    if (!name || name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Workspace name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    const slugBase = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = `${slugBase || "workspace"}-${Date.now().toString(36)}`;

    const { workspaces, workspaceMembers } = await getCollections();
    const now = new Date();
    const wsRes = await workspaces.insertOne({
      name,
      slug,
      createdAt: now,
      updatedAt: now,
    });

    await workspaceMembers.insertOne({
      workspaceId: wsRes.insertedId,
      userId: new ObjectId(ctx.userId),
      role: "owner",
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(
      {
        workspace: {
          id: wsRes.insertedId.toHexString(),
          name,
          slug,
          role: "owner",
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Failed to create workspace." },
      { status: 500 }
    );
  }
}

