import { NextResponse } from "next/server";
import { z } from "zod";
import { recordLinkedInAuditEvent } from "@/Backend/lib/linkedin/audit";
import { createAudienceForClient } from "@/Backend/lib/linkedin/audiences";
import { requireLinkedInContext } from "@/Backend/lib/linkedin/context";
import { assertCan } from "@/Backend/lib/linkedin/policy";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  readLinkedInJsonBody,
} from "@/Backend/lib/linkedin/route-utils";

const requestSchema = z.object({
  adAccountId: z.union([z.string().trim().min(1), z.number().int().positive()]),
  audienceName: z.string().trim().min(1).max(200),
  audienceType: z.enum(["contact_list", "company_list"]),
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

    const result = await createAudienceForClient({
      workspaceId,
      ...parsed.data,
    });
    await recordLinkedInAuditEvent({
      workspaceId,
      userId: ctx.userId,
      action: "audience_create",
      target: result.segmentId,
      metadata: { audienceType: parsed.data.audienceType },
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
