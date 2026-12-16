import crypto from "crypto";
import { NextResponse } from "next/server";
import { runLinkedInTokenRefresh } from "@/Backend/lib/linkedin/refresh";

function verifyCronSecret(request: Request): { ok: boolean; status: number } {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    return { ok: false, status: 500 };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) {
    return { ok: false, status: 401 };
  }

  const provided = authHeader.slice(prefix.length).trim();
  const bufA = Buffer.from(expected, "utf8");
  const bufB = Buffer.from(provided, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, status: 401 };
  }

  return { ok: true, status: 200 };
}

export { runLinkedInTokenRefresh };

async function handleCron(request: Request) {
  const auth = verifyCronSecret(request);
  if (!auth.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          auth.status === 500
            ? "CRON_SECRET is not configured."
            : "Unauthorized.",
      },
      { status: auth.status }
    );
  }

  // TODO: Register Meta (Facebook/Instagram) 60-day token refresh here when Meta OAuth is added.
  const linkedin = await runLinkedInTokenRefresh();

  return NextResponse.json({
    ok: true,
    linkedin,
  });
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
