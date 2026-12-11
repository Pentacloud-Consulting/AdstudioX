import { NextResponse } from "next/server";
import { linkedInStore } from "@/Backend/lib/linkedin/store";
import { linkedInRouteError, unauthorizedLinkedInResponse } from "@/Backend/lib/linkedin/route-utils";
import { getAuthenticatedStorageOrg } from "@/Backend/Storage/shared/auth.middleware";

async function disconnect() {
  try {
    const org = await getAuthenticatedStorageOrg();
    if (!org) return unauthorizedLinkedInResponse();

    const deleted = await linkedInStore.deleteClientLinkedInData(org.email, "ads");
    return NextResponse.json({ ok: true, ...deleted });
  } catch (error) {
    return linkedInRouteError(error);
  }
}

export async function POST() {
  return disconnect();
}

export async function DELETE() {
  return disconnect();
}
