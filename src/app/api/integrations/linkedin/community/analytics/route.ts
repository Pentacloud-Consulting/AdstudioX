import { NextResponse } from "next/server";
import { getAuthenticatedClientId } from "@/Backend/lib/linkedin/auth";
import {
  getOrganizationAnalyticsForClient,
  getPostShareAnalyticsForClient,
  LinkedInCommunityError,
} from "@/Backend/lib/linkedin/community";

export async function GET(request: Request) {
  const clientId = await getAuthenticatedClientId();
  if (!clientId) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
  if (!organizationId) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId query parameter is required.",
      },
      { status: 400 }
    );
  }

  const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";
  if (postUrn) {
    try {
      const postAnalytics = await getPostShareAnalyticsForClient({
        clientId,
        organizationId,
        postUrn,
      });
      return NextResponse.json({ ok: true, postAnalytics });
    } catch (err) {
      if (err instanceof LinkedInCommunityError) {
        return NextResponse.json(
          { ok: false, code: err.code, error: err.message },
          { status: err.status }
        );
      }
      const safeMsg = err instanceof Error ? err.message : "unknown_error";
      console.error("[linkedin-community] Unexpected error in post analytics GET:", safeMsg);
      return NextResponse.json(
        {
          ok: false,
          code: "linkedin_rejected",
          error: `Failed to load post analytics: ${safeMsg}`,
        },
        { status: 500 }
      );
    }
  }

  const daysParam = Number(url.searchParams.get("days") ?? "7");
  if (!Number.isInteger(daysParam) || ![7, 30, 90].includes(daysParam)) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "days must be 7, 30, or 90.",
      },
      { status: 400 }
    );
  }

  try {
    const report = await getOrganizationAnalyticsForClient({
      clientId,
      organizationId,
      days: daysParam,
    });
    return NextResponse.json({ ok: true, ...report });
  } catch (err) {
    if (err instanceof LinkedInCommunityError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    const safeMsg = err instanceof Error ? err.message : "unknown_error";
    console.error("[linkedin-community] Unexpected error in analytics GET:", safeMsg);
    return NextResponse.json(
      {
        ok: false,
        code: "linkedin_rejected",
        error: `Failed to load page analytics: ${safeMsg}`,
      },
      { status: 500 }
    );
  }
}
