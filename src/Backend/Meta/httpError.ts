import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
} from "@/Backend/Auth/workspaceSession";
import { ClientByosStorageRequiredError } from "@/Backend/DB/clientByosDb";
import { DatabaseConfigurationError } from "@/Backend/DB/mongodb";
import { MetaApiError } from "@/Backend/Meta/graphClient";
import { safeLog } from "@/Backend/Security/logger";

export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const proto =
    request.headers.get("x-forwarded-proto") ||
    url.protocol.replace(":", "") ||
    "http";
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
  return `${proto}://${host}`;
}

export function handleApiError(err: unknown, contextEvent: string): NextResponse {
  if (err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (
    err instanceof DatabaseConfigurationError ||
    err instanceof ClientByosStorageRequiredError
  ) {
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  if (err instanceof MetaApiError) {
    return NextResponse.json(
      {
        error: err.message,
        metaCode: err.code,
        metaSubcode: err.errorSubcode,
      },
      { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
    );
  }

  const message =
    err instanceof Error ? err.message : "An unexpected server error occurred.";
  safeLog("error", contextEvent, { message });
  return NextResponse.json({ error: message }, { status: 500 });
}

