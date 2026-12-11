import { NextResponse } from "next/server";
import { z } from "zod";
import { syncLinkedInAudienceForClient } from "@/Backend/lib/linkedin/audiences";
import {
  invalidLinkedInRequest,
  linkedInRouteError,
  readLinkedInJsonBody,
  unauthorizedLinkedInResponse,
} from "@/Backend/lib/linkedin/route-utils";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

const requestSchema = z.object({
  adAccountId: z.union([z.string().trim().min(1), z.number().int().positive()]),
  audienceName: z.string().trim().min(1).max(200),
  emails: z.array(z.unknown()),
});

export async function POST(request: Request) {
  const org = await getAuthenticatedStorageOrg();
  if (!org) return unauthorizedLinkedInResponse();

  const body = await readLinkedInJsonBody(request);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return invalidLinkedInRequest(
      parsed.error.issues[0]?.message ?? "Invalid audience request."
    );
  }

  try {
    const result = await syncLinkedInAudienceForClient({
      clientId: org.email,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return linkedInRouteError(error);
  }
}
