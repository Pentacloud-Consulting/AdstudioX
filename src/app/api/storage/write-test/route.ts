import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  verifyAdminSessionToken,
} from "@/Backend/Sign/Login Backend";
import { StorageError, storageRouter } from "@/Backend/Storage/core";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";
import { buildJsonErrorResponse } from "@/Backend/Storage/shared/errors";

const writeTestSchema = z.object({
  kind: z.enum(["draft", "sentiment", "report"]).default("draft"),
  count: z.number().int().min(1).max(100).default(1),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const org = await getAuthenticatedStorageOrg();
  if (!org) {
    return buildJsonErrorResponse("UNAUTHORIZED", 401, "Authentication required.");
  }

  // Allow only in development or for admin users; return 404 otherwise.
  if (process.env.NODE_ENV === "production") {
    const cookieStore = await cookies();
    const sessionUser = verifyAdminSessionToken(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    const isAdmin = Boolean(
      sessionUser &&
        (sessionUser.role.toLowerCase().includes("admin") ||
          sessionUser.email.toLowerCase() === "admin@pentacloud.com")
    );
    if (!isAdmin) {
      return buildJsonErrorResponse("NOT_FOUND", 404, "Not found.");
    }
  }

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as unknown;
    }
  } catch {
    return buildJsonErrorResponse("INVALID_JSON", 400, "Invalid JSON request body.");
  }

  const parsed = writeTestSchema.safeParse(body);
  if (!parsed.success) {
    return buildJsonErrorResponse(
      "VALIDATION_ERROR",
      400,
      parsed.error.issues[0]?.message ?? "Invalid write-test request."
    );
  }

  const { kind, count, payload } = parsed.data;
  const now = new Date().toISOString();

  const items = Array.from({ length: count }, (_, idx) => {
    const id = `test-${crypto.randomUUID().slice(0, 8)}-${idx + 1}`;
    const defaultPayload: Record<string, unknown> =
      kind === "draft"
        ? {
            draftId: id,
            channel: "instagram",
            caption: "Zero-retention BYOS router verification draft.",
            createdAt: now,
          }
        : kind === "sentiment"
          ? {
              commentId: id,
              score: 0.92,
              label: "positive",
              analyzedAt: now,
            }
          : {
              reportId: id,
              period: now.slice(0, 10),
              impressions: 1240,
              generatedAt: now,
            };

    return {
      payload: payload ?? defaultPayload,
      meta: {
        workspaceId: org.orgId,
        id,
        timestamp: now,
      },
    };
  });

  try {
    const results = await storageRouter.writeBatch(org.orgId, kind, items);
    return NextResponse.json({
      ok: true,
      workspaceId: org.orgId,
      kind,
      writtenCount: results.length,
      provider: results[0]?.provider ?? null,
      results,
    });
  } catch (err) {
    if (err instanceof StorageError) {
      return buildJsonErrorResponse(err.code, err.statusCode, err.message);
    }
    return buildJsonErrorResponse(
      "WRITE_FAILED",
      502,
      err instanceof Error ? err.message : "Failed to route test write."
    );
  }
}
