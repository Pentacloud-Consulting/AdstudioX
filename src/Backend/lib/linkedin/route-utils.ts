import { NextResponse } from "next/server";
import {
  LinkedInAudienceError,
} from "./audiences";
import { LinkedInAnalyticsError } from "./analytics";
import { StorageError } from "../../Storage/core";

export function unauthorizedLinkedInResponse(): NextResponse {
  return NextResponse.json(
    { ok: false, code: "unauthorized", error: "Authentication required." },
    { status: 401 }
  );
}

export function invalidLinkedInRequest(message: string): NextResponse {
  return NextResponse.json(
    { ok: false, code: "invalid_request", error: message },
    { status: 400 }
  );
}

export function linkedInRouteError(error: unknown): NextResponse {
  if (error instanceof LinkedInAudienceError) {
    return NextResponse.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof LinkedInAnalyticsError) {
    return NextResponse.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof StorageError) {
    return NextResponse.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.statusCode }
    );
  }

  console.error(
    "[linkedin-ads] Unhandled route error:",
    error instanceof Error ? error.name : "unknown"
  );
  return NextResponse.json(
    { ok: false, code: "internal_error", error: "LinkedIn request failed." },
    { status: 500 }
  );
}

export async function readLinkedInJsonBody(
  request: Request
): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
