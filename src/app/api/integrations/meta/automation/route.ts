import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import {
  createMetaAutomationRule,
  deleteMetaAutomationRule,
  listMetaAutomationRules,
  updateMetaAutomationRule,
} from "@/Backend/Meta/automation";
import { handleApiError } from "@/Backend/Meta/httpError";

const createRuleSchema = z.object({
  name: z.string().min(1).max(120),
  platform: z.enum(["all", "facebook", "instagram"]).default("all"),
  keywordMatchType: z.enum(["contains", "exact", "any"]).default("contains"),
  keywords: z.array(z.string()).default([]),
  replyCommentText: z.string().max(1000).nullable().optional(),
  sendDmText: z.string().max(1000).nullable().optional(),
  enabled: z.boolean().optional(),
});

const patchRuleSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  platform: z.enum(["all", "facebook", "instagram"]).optional(),
  keywordMatchType: z.enum(["contains", "exact", "any"]).optional(),
  keywords: z.array(z.string()).optional(),
  replyCommentText: z.string().max(1000).nullable().optional(),
  sendDmText: z.string().max(1000).nullable().optional(),
  enabled: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await requireWorkspaceSession();
    const rules = await listMetaAutomationRules(ctx.workspaceId);
    return NextResponse.json({ ok: true, rules });
  } catch (err) {
    return handleApiError(err, "meta.automation.get");
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = createRuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid rule payload." },
        { status: 400 }
      );
    }
    if (!parsed.data.replyCommentText?.trim() && !parsed.data.sendDmText?.trim()) {
      return NextResponse.json(
        { ok: false, error: "Provide at least a comment auto-reply or a DM message." },
        { status: 400 }
      );
    }

    const rule = await createMetaAutomationRule(ctx.workspaceId, parsed.data);
    return NextResponse.json({ ok: true, rule }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "meta.automation.post");
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const body = await request.json().catch(() => ({}));
    const parsed = patchRuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid update payload." },
        { status: 400 }
      );
    }

    const { id, ...patch } = parsed.data;
    const rule = await updateMetaAutomationRule(ctx.workspaceId, id, patch);
    if (!rule) {
      return NextResponse.json({ ok: false, error: "Rule not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, rule });
  } catch (err) {
    return handleApiError(err, "meta.automation.patch");
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "id is required." }, { status: 400 });
    }
    const deleted = await deleteMetaAutomationRule(ctx.workspaceId, id);
    return NextResponse.json({ ok: deleted });
  } catch (err) {
    return handleApiError(err, "meta.automation.delete");
  }
}

