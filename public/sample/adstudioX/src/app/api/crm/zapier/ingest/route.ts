import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertZapierRateLimit,
  CrmServiceError,
  resolveWorkspaceFromZapierKey,
  syncEmailsToAudience,
  upsertZapierReportLeads,
} from "@/Backend/CRM";

const MAX_EMAILS = 1000;

const emailsField = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (value === undefined) return [] as string[];
    const parts = Array.isArray(value) ? value : value.split(/[\s,;]+/);
    return parts.map((p) => p.trim()).filter((p) => p.length > 0);
  });

const ingestSchema = z.object({
  email: z.string().optional(),
  emails: emailsField,
  destination: z.enum(["meta", "linkedin"]),
  adAccountId: z.string().min(1),
  audienceName: z.string().min(1).max(160),
  audienceId: z.string().optional(),
  reportName: z.string().optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
});

function readKey(request: Request): string {
  const header = request.headers.get("x-adstudiox-key");
  if (header) return header;
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : "";
}

/**
 * Public webhook for Zapier. Authenticated by a per-workspace key (header
 * `x-adstudiox-key` or `Authorization: Bearer`). Emails are hashed in memory
 * and forwarded to Meta / LinkedIn; they are never stored or logged.
 */
export async function POST(request: Request) {
  try {
    const rawKey = readKey(request);
    const workspaceId = rawKey
      ? await resolveWorkspaceFromZapierKey(rawKey)
      : null;
    if (!workspaceId) {
      return NextResponse.json(
        { ok: false, code: "unauthorized", error: "Invalid or missing webhook key." },
        { status: 401 }
      );
    }
    assertZapierRateLimit(workspaceId);

    const body = await request.json().catch(() => ({}));
    const parsed = ingestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: parsed.error.issues[0]?.message || "Invalid payload.",
        },
        { status: 400 }
      );
    }

    const emails = [
      ...parsed.data.emails,
      ...(parsed.data.email ? [parsed.data.email.trim()] : []),
    ].filter((e) => e.length > 0);
    if (emails.length === 0) {
      return NextResponse.json(
        { ok: false, code: "invalid_request", error: "Send `email` or `emails`." },
        { status: 400 }
      );
    }
    if (emails.length > MAX_EMAILS) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_request",
          error: `Maximum ${MAX_EMAILS} emails per request.`,
        },
        { status: 400 }
      );
    }

    const result = await syncEmailsToAudience({
      workspaceId,
      emails,
      destination: parsed.data.destination,
      adAccountId: parsed.data.adAccountId,
      audienceName: parsed.data.audienceName,
      existingAudienceId: parsed.data.audienceId,
    });

    if (parsed.data.fields && Object.keys(parsed.data.fields).length > 0) {
      const normalizedFields: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.data.fields)) {
        if (v !== null && v !== undefined && String(v).trim().length > 0) {
          normalizedFields[k] = String(v).trim();
        }
      }
      if (Object.keys(normalizedFields).length > 0) {
        await upsertZapierReportLeads({
          workspaceId,
          reportName:
            parsed.data.reportName?.trim() || parsed.data.audienceName,
          rows: [
            {
              email: emails[0],
              fields: {
                ...(emails[0] && !normalizedFields.email
                  ? { email: emails[0] }
                  : {}),
                ...normalizedFields,
              },
            },
          ],
        }).catch(() => {});
      }
    }

    // Counts and audience ID only: no contact data is ever echoed back.
    return NextResponse.json({
      ok: true,
      audienceId: result.remoteAudienceId,
      fetched: result.fetchedCount,
      hashed: result.validHashedCount,
      skipped: result.skippedInvalidCount,
      succeeded: result.succeededCount,
      failed: result.failedCount,
    });
  } catch (err) {
    if (err instanceof CrmServiceError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { ok: false, code: "internal_error", error: "Zapier sync failed." },
      { status: 500 }
    );
  }
}

