import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "@/Backend/Auth/workspaceSession";
import { handleApiError } from "@/Backend/Meta/httpError";

function isAllowedMetaCdnUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    const allowed =
      host === "fbcdn.net" ||
      host.endsWith(".fbcdn.net") ||
      host === "cdninstagram.com" ||
      host.endsWith(".cdninstagram.com");
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    await requireWorkspaceSession();
    const url = new URL(request.url);
    const targetRaw = url.searchParams.get("url");
    if (!targetRaw) {
      return NextResponse.json(
        { error: "Missing url parameter." },
        { status: 400 }
      );
    }

    const target = isAllowedMetaCdnUrl(targetRaw);
    if (!target) {
      return NextResponse.json(
        { error: "Invalid Meta CDN media URL." },
        { status: 400 }
      );
    }

    const forwardHeaders: Record<string, string> = {};
    const range = request.headers.get("range");
    if (range) {
      forwardHeaders.Range = range;
    }

    const upstream = await fetch(target.toString(), {
      method: "GET",
      headers: forwardHeaders,
      redirect: "follow",
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: "Upstream Meta video unavailable." },
        { status: upstream.status }
      );
    }

    const headers = new Headers();
    const contentType = upstream.headers.get("content-type") || "video/mp4";
    headers.set("Content-Type", contentType);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);
    headers.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    headers.set("Cache-Control", "private, max-age=300");

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (err) {
    return handleApiError(err, "meta.media.proxy");
  }
}

