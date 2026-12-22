import type { AuthenticatedOrgContext } from "../types/mongodb.types";
import { MongoConnectorError } from "../utils/errors";
import { getAuthenticatedStorageOrg } from "../../shared/auth.middleware";

export async function requireAuthenticatedOrg(): Promise<AuthenticatedOrgContext> {
  const org = await getAuthenticatedStorageOrg();
  if (!org) {
    throw new MongoConnectorError(
      "AUTH_FAILED",
      401,
      "Authentication required. Please sign in to manage storage connectors."
    );
  }
  return org;
}
