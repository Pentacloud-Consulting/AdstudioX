import { NextResponse } from "next/server";
import { getAuthenticatedClientId } from "@/Backend/lib/linkedin/auth";
import type { LinkedInAppKey } from "@/Backend/lib/linkedin/config";
import { linkedInStore } from "@/Backend/lib/linkedin/store";

async function resolveAppKey(request: Request): Promise<LinkedInAppKey> {
  const url = new URL(request.url);
  const queryApp = url.searchParams.get("app")?.trim();
  if (
    queryApp === "community" ||
    queryApp === "ads" ||
    queryApp === "member"
  ) {
    return queryApp;
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as {
      appKey?: string;
    };
    if (
      body.appKey === "community" ||
      body.appKey === "ads" ||
      body.appKey === "member"
    ) {
      return body.appKey;
    }
  }

  return "ads";
}

async function handleDisconnect(request: Request) {
  const clientId = await getAuthenticatedClientId();
  if (!clientId) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  const appKey = await resolveAppKey(request);
  const result = await linkedInStore.deleteClientLinkedInData(clientId, appKey);
  return NextResponse.json({
    ok: true,
    appKey,
    ...result,
  });
}

export async function POST(request: Request) {
  return handleDisconnect(request);
}

export async function DELETE(request: Request) {
  return handleDisconnect(request);
}
