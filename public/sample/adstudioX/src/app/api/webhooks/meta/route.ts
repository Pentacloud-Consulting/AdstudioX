import { NextResponse } from "next/server";
import { getMetaWebhookVerifyToken } from "@/Backend/Config/env";
import { processMetaWebhookEvent } from "@/Backend/Meta/inbox";
import { safeLog } from "@/Backend/Security/logger";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const verifyToken = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    verifyToken &&
    verifyToken === getMetaWebhookVerifyToken() &&
    challenge
  ) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json(
    { error: "Webhook verification failed." },
    { status: 403 }
  );
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("x-hub-signature-256");

    const result = await processMetaWebhookEvent({
      rawBody,
      signatureHeader,
    });

    return NextResponse.json({ ok: true, processed: result.processed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process Meta webhook.";
    const isSignatureError =
      message.toLowerCase().includes("signature") ||
      message.toLowerCase().includes("json");
    safeLog("warn", "meta.webhook.post.error", { message });
    return NextResponse.json(
      { error: message },
      { status: isSignatureError ? 403 : 500 }
    );
  }
}

