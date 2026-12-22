import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  REMEMBER_COOKIE_NAME,
  readRememberMeEmail,
} from "@/Backend/Sign/Remember Me";

export async function GET() {
  const cookieStore = await cookies();
  const rememberToken = cookieStore.get(REMEMBER_COOKIE_NAME)?.value;
  const email = readRememberMeEmail(rememberToken);

  if (!email) {
    return NextResponse.json({ remembered: false, email: null });
  }

  return NextResponse.json({ remembered: true, email });
}
