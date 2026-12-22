import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { DatabaseConfigurationError } from "@/Backend/DB/mongodb";
import { safeLog } from "@/Backend/Security/logger";
import { StorageError } from "@/Backend/Storage/core";
import { LinkedInAnalyticsError } from "./analytics";
import { LinkedInAudienceError } from "./audiences";
import { LinkedInCommunityError } from "./community";

export function unauthorizedLinkedInResponse(): NextResponse {
  return NextResponse.json(
    { ok: false, code: "unauthorized", error: "Please sign in to continue." },
    { status: 401 }
  );
}

export function invalidLinkedInRequest(message: string): NextResponse {
  return NextResponse.json(
    { ok: false, code: "invalid_request", error: message },
    { status: 400 }
  );
}

function toFriendlyMessage(error: { code: string; message: string }): string {
  if (
    error.code === "no_connection" ||
    error.code === "needs_reconnect" ||
    /not connected/i.test(error.message)
  ) {
    return error.code === "needs_reconnect"
      ? "Your LinkedIn connection needs to be reconnected."
      : "LinkedIn is not set up for this workspace yet.";
  }
  return error.message;
}

export function linkedInRouteError(error: unknown): NextResponse {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json(
      { ok: false, code: "unauthorized", error: "Please sign in to continue." },
      { status: 401 }
    );
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json(
      {
        ok: false,
        code: "forbidden",
        error:
          "You do not have permission to perform this action in this workspace.",
      },
      { status: 403 }
    );
  }
  if (error instanceof DatabaseConfigurationError) {
    return NextResponse.json(
      {
        ok: false,
        code: "database_not_configured",
        error: "Database is not configured for this workspace.",
      },
      { status: 503 }
    );
  }
  if (error instanceof LinkedInAudienceError) {
    return NextResponse.json(
      {
        ok: false,
        code: error.code,
        error: toFriendlyMessage(error),
      },
      { status: error.status }
    );
  }
  if (error instanceof LinkedInAnalyticsError) {
    return NextResponse.json(
      {
        ok: false,
        code: error.code,
        error: toFriendlyMessage(error),
      },
      { status: error.status }
    );
  }
  if (error instanceof LinkedInCommunityError) {
    return NextResponse.json(
      {
        ok: false,
        code: error.code,
        error: toFriendlyMessage(error),
      },
      { status: error.status }
    );
  }
  if (error instanceof StorageError) {
    return NextResponse.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.statusCode }
    );
  }

  safeLog("error", "linkedin.route.unhandled_error", {
    errorName: error instanceof Error ? error.name : "unknown",
  });
  return NextResponse.json(
    {
      ok: false,
      code: "internal_error",
      error: "Unable to complete your LinkedIn request right now.",
    },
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
