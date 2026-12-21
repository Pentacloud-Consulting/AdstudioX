import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";
import {
  canReviewPostApprovals,
  listPostApprovals,
  listWorkspaceTeamMembers,
  reviewPostApproval,
  submitPostForApproval,
} from "@/Backend/Publisher/approvals";

const submitSchema = z.object({
  action: z.literal("submit"),
  targetType: z.enum(["scheduled_post", "draft"]).default("scheduled_post"),
  targetId: z.string().min(1),
  title: z.string().min(1).max(160),
  contentPreview: z.string().max(500).default(""),
  channel: z.enum(["facebook", "instagram", "linkedin", "multi"]).default("multi"),
  scheduledFor: z.string().nullable().optional(),
});

const reviewSchema = z.object({
  action: z.literal("review"),
  id: z.string().min(1),
  decision: z.enum(["approved", "changes_requested"]),
  reviewNote: z.string().max(300).nullable().optional(),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const [approvals, teamMembers] = await Promise.all([
      listPostApprovals(ctx.workspaceId),
      listWorkspaceTeamMembers(ctx.workspaceId),
    ]);

    return NextResponse.json({
      ok: true,
      role: ctx.role,
      canApprove: canReviewPostApprovals(ctx.role),
      approvals,
      teamMembers,
    });
  } catch (err) {
    return handleApiError(err, "publisher.approvals.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));

    if ((body as { action?: string }).action === "review") {
      const parsed = reviewSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: parsed.error.issues[0]?.message || "Invalid review payload." },
          { status: 400 }
        );
      }
      const approval = await reviewPostApproval(ctx, parsed.data);
      if (!approval) {
        return NextResponse.json(
          { ok: false, error: "Approval request not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, approval });
    }

    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid submission payload." },
        { status: 400 }
      );
    }

    const approval = await submitPostForApproval(ctx, parsed.data);
    return NextResponse.json({ ok: true, approval }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "publisher.approvals.post");
  }
}

