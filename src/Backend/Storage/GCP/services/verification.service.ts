import {
  VERIFICATION_LABEL_KEY,
  getPlatformServiceAccountEmail,
} from "../config/constants";
import { getOrCreateGcpVerificationToken } from "../models/connector.model";
import type { GcpVerificationCheck } from "../types/gcp.types";
import { GcpConnectorError } from "../utils/errors";

export async function getGcpSetupContextForOrg(orgId: string): Promise<{
  platformServiceAccountEmail: string;
  verificationToken: string;
}> {
  const verificationToken = await getOrCreateGcpVerificationToken(orgId);
  return {
    platformServiceAccountEmail: getPlatformServiceAccountEmail(),
    verificationToken,
  };
}

/**
 * Verifies bucket ownership by comparing the GCS bucket label `adstudiox-verify`
 * against the server-generated verification token for this organization.
 */
export function verifyBucketOwnershipLabel(
  labels: Record<string, string> | undefined,
  expectedToken: string
): GcpVerificationCheck {
  const actual = labels?.[VERIFICATION_LABEL_KEY]?.trim();

  if (!actual) {
    throw new GcpConnectorError(
      "VERIFICATION_FAILED",
      403,
      `Missing bucket verification label "${VERIFICATION_LABEL_KEY}=${expectedToken}".`
    );
  }

  if (actual !== expectedToken) {
    throw new GcpConnectorError(
      "VERIFICATION_FAILED",
      403,
      `Bucket verification label "${VERIFICATION_LABEL_KEY}" does not match your workspace token.`
    );
  }

  return {
    name: "Bucket Ownership Label",
    passed: true,
    message: `Verified "${VERIFICATION_LABEL_KEY}" label matches workspace token.`,
  };
}
