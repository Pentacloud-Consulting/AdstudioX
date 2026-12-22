import { NextResponse } from "next/server";
import { z } from "zod";
import { recordLinkedInAuditEvent } from "@/Backend/LinkedIn/audit";
import { syncLinkedInAudienceForClient } from "@/Backend/LinkedIn/audiences";
import { requireLinkedInContext } from "@/Backend/LinkedIn/context";
import { assertCan } from "@/Backend/LinkedIn/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  readLinkedInJsonBody,
} from "@/Backend/LinkedIn/route-utils";

const requestSchema = z.object({
  adAccountId: z.union([z.string().trim().min(1), z.number().int().positive()]),
  audienceName: z.string().trim().min(1).max(200),
  emails: z.array(z.unknown()),
});

export async function POST(request: Request) {
  try {
    const { ctx, workspaceId } = await requireLinkedInContext();
    assertCan(ctx, "manage_audiences");

    const body = await readLinkedInJsonBody(request);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return invalidLinkedInRequest(
        parsed.error.issues[0]?.message ?? "Invalid audience request."
      );
    }

    const result = await syncLinkedInAudienceForClient({
      workspaceId,
      ...parsed.data,
    });
    await recordLinkedInAuditEvent({
      workspaceId,
      userId: ctx.userId,
      action: "audience_create",
      target: result.segmentId,
      metadata: { audienceType: "contact_list", totalValid: result.validHashed },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
