import type { AuthenticatedOrgContext } from "../types/aws.types";
import { AwsConnectorError } from "../utils/errors";
import { getAuthenticatedStorageOrg } from "../../shared/auth.middleware";

export async function requireAuthenticatedOrg(): Promise<AuthenticatedOrgContext> {
  const org = await getAuthenticatedStorageOrg();
  if (!org) {
    throw new AwsConnectorError(
      "ACCESS_DENIED",
      401,
      "Authentication required. Please sign in to manage AWS S3 connectors."
    );
  }
  return org;
}
