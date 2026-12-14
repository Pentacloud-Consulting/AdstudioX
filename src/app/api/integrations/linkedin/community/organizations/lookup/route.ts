import { NextResponse } from "next/server";
import { getAuthenticatedClientId } from "@/Backend/lib/linkedin/auth";
import {
  LinkedInCommunityError,
  lookupOrganizationByVanityNameForClient,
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
  const query = url.searchParams.get("query")?.trim() ?? "";
  if (!query) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "Please enter a company page URL or vanity name.",
      },
      { status: 400 }
    );
  }

  try {
    const organization = await lookupOrganizationByVanityNameForClient({
      clientId,
      query,
    });
    return NextResponse.json({ ok: true, organization });
  } catch (err) {
    if (err instanceof LinkedInCommunityError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    const safeMsg = err instanceof Error ? err.message : "unknown_error";
    console.error(
      "[linkedin-community] Unexpected error in organizations lookup GET:",
      safeMsg
    );
    return NextResponse.json(
      {
        ok: false,
        code: "linkedin_rejected",
        error: "Could not look up that LinkedIn company page right now.",
      },
      { status: 500 }
    );
  }
}
