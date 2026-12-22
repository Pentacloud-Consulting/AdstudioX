import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  verifyAdminSessionToken,
} from "@/Backend/Sign/Login Backend";
import type { SharedAuthOrgContext } from "./types";

function slugifyOrg(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "default-org"
  );
}

/**
 * Verifies the logged-in user's session cookie and returns the scoped org context,
 * or null if unauthenticated.
 */
export async function getAuthenticatedStorageOrg(): Promise<SharedAuthOrgContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const user = verifyAdminSessionToken(token);

  if (!user) {
    return null;
  }

  return {
    orgId: slugifyOrg(user.company || user.email),
    email: user.email,
    name: user.name,
  };
}
