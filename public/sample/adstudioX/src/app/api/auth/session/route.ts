import { NextResponse } from "next/server";
import {
  requireWorkspaceSession,
  UnauthorizedError,
  ForbiddenError,
} from "@/Backend/Auth/workspaceSession";

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    return NextResponse.json({
      authenticated: true,
      user: {
        email: ctx.email,
        name: ctx.name,
        role: ctx.role,
        company: ctx.workspaceName,
        userId: ctx.userId,
        workspaceId: ctx.workspaceId,
        workspaceName: ctx.workspaceName,
      },
      workspace: {
        id: ctx.workspaceId,
        name: ctx.workspaceName,
        slug: ctx.workspaceSlug,
        role: ctx.role,
      },
    });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json(
        { authenticated: false, user: null, error: err.message },
        { status: 403 }
      );
    }
    if (err instanceof UnauthorizedError) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 401 }
    );
  }
}
