import { NextResponse } from "next/server";
import {
  readMediaAssetBytes,
  resolveSignedMediaAsset,
} from "@/Backend/Media/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const exp = url.searchParams.get("exp");
  const sig = url.searchParams.get("sig");

  const asset = await resolveSignedMediaAsset(id, exp, sig);
  if (!asset) {
    return NextResponse.json(
      { error: "Invalid or expired media access token." },
      { status: 403 }
    );
  }

  try {
    const buffer = await readMediaAssetBytes(asset);
    const sizeBytes = buffer.length;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader && rangeHeader.startsWith("bytes=")) {
      const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
      const start = Math.max(0, Number(startStr) || 0);
      const end = endStr
        ? Math.min(sizeBytes - 1, Number(endStr))
        : sizeBytes - 1;
      if (start <= end && start < sizeBytes) {
        const slice = buffer.subarray(start, end + 1);
        return new NextResponse(new Uint8Array(slice), {
          status: 206,
          headers: {
            "Content-Type": asset.mimeType,
            "Content-Length": String(slice.length),
            "Content-Range": `bytes ${start}-${end}/${sizeBytes}`,
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=3600",
          },
        });
      }
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(sizeBytes),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Media file unavailable." },
      { status: 404 }
    );
  }
}

