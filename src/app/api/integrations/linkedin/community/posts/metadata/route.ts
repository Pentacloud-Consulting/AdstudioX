import { NextResponse } from "next/server";
import { getAuthenticatedClientId } from "@/Backend/lib/linkedin/auth";
import {
  getPostSocialMetadataForClient,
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
  const postUrn = url.searchParams.get("postUrn")?.trim() ?? "";

  if (!organizationId || !postUrn) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_request",
        error: "organizationId and postUrn query parameters are required.",
      },
      { status: 400 }
    );
  }

  try {
    const counts = await getPostSocialMetadataForClient({
      clientId,
      organizationId,
      postUrn,
    });
    return NextResponse.json({ ok: true, counts });
  } catch (err) {
    if (err instanceof LinkedInCommunityError) {
      return NextResponse.json(
        { ok: false, code: err.code, error: err.message },
        { status: err.status }
      );
    }
    const safeMsg = err instanceof Error ? err.message : "unknown_error";
    console.error("[linkedin-community] Unexpected error in metadata GET:", safeMsg);
    return NextResponse.json(
      {
        ok: false,
        code: "linkedin_rejected",
        error: `Failed to fetch post counts: ${safeMsg}`,
      },
      { status: 500 }
    );
  }
}
