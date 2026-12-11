import crypto from "crypto";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  verifyAdminSessionToken,
} from "@/Backend/Sign/Login Backend";

export const LINKEDIN_STATE_COOKIE_NAME = "adstudiox_linkedin_oauth_state";
export const LINKEDIN_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

export async function getAuthenticatedClientId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const user = verifyAdminSessionToken(token);
  return user?.email ?? null;
}

export function isSecureRequest(request: Request): boolean {
  return (
    request.headers.get("x-forwarded-proto") === "https" ||
    request.url.startsWith("https://") ||
    process.env.NODE_ENV === "production"
  );
}

export function safeVerifyState(
  expectedState: string | undefined,
  providedState: string | null
): boolean {
  if (!expectedState || !providedState) return false;
  const bufA = Buffer.from(expectedState, "utf8");
  const bufB = Buffer.from(providedState, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
