import { NextResponse } from "next/server";
import {
  authenticateWorkspaceUser,
  createAdminSessionToken,
  SESSION_COOKIE_NAME,
} from "@/Backend/Sign/Login Backend";
import {
  applyRememberMeCookie,
  getSessionOptionsForRememberMe,
} from "@/Backend/Sign/Remember Me";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
      rememberMe?: boolean;
    };

    const result = await authenticateWorkspaceUser(
      body.email ?? "",
      body.password ?? ""
    );

    if (!result.valid || !result.user || !result.claims) {
      return NextResponse.json(
        { ok: false, error: result.error || "Invalid credentials." },
        { status: 401 }
      );
    }

    const rememberMe = Boolean(body.rememberMe);
    const { tokenTtlMs, cookieMaxAge } =
      getSessionOptionsForRememberMe(rememberMe);
    const token = createAdminSessionToken(result.claims, tokenTtlMs);
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");

    const response = NextResponse.json({
      ok: true,
      user: result.user,
      rememberMe,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      ...(cookieMaxAge ? { maxAge: cookieMaxAge } : {}),
    });

    applyRememberMeCookie(response, result.user.email, rememberMe, isHttps);

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
