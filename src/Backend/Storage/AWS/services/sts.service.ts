import { AssumeRoleCommand, STSClient } from "@aws-sdk/client-sts";
import {
  AWS_REQUEST_TIMEOUT_MS,
  STS_SESSION_DURATION_SECONDS,
} from "../config/constants";
import { AwsConnectorError, mapAwsSdkError } from "../utils/errors";
import { validateRoleArn } from "../utils/bucket.util";

export interface TemporaryStsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expirationMs: number;
}

function createPlatformStsClient(region: string): STSClient {
  const accessKeyId =
    process.env.AWS_STS_ACCESS_KEY_ID?.trim() ||
    process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey =
    process.env.AWS_STS_SECRET_ACCESS_KEY?.trim() ||
    process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const sessionToken = process.env.AWS_STS_SESSION_TOKEN?.trim();

  return new STSClient({
    region,
    requestHandler: {
      requestTimeout: AWS_REQUEST_TIMEOUT_MS,
    },
    ...(accessKeyId && secretAccessKey
      ? {
          credentials: {
            accessKeyId,
            secretAccessKey,
            ...(sessionToken ? { sessionToken } : {}),
          },
        }
      : {}),
  });
}

/**
 * Assumes a customer IAM Role using server-generated ExternalId (anti-confused-deputy).
 */
export async function assumeCustomerIamRole(params: {
  orgId: string;
  region: string;
  roleArn: string;
  externalId: string;
}): Promise<TemporaryStsCredentials> {
  const validArn = validateRoleArn(params.roleArn);
  const sts = createPlatformStsClient(params.region);
  const safeSessionOrg = params.orgId.replace(/[^a-zA-Z0-9+=,.@-]/g, "-").slice(0, 32);

  try {
    const response = await sts.send(
      new AssumeRoleCommand({
        RoleArn: validArn,
        RoleSessionName: `adstudiox-${safeSessionOrg || "tenant"}`,
        ExternalId: params.externalId,
        DurationSeconds: STS_SESSION_DURATION_SECONDS,
      }),
      {
        abortSignal: AbortSignal.timeout(AWS_REQUEST_TIMEOUT_MS),
      }
    );

    const creds = response.Credentials;
    if (!creds?.AccessKeyId || !creds.SecretAccessKey || !creds.SessionToken) {
      throw new AwsConnectorError(
        "ROLE_ASSUME_FAILED",
        403,
        "STS AssumeRole did not return temporary credentials."
      );
    }

    return {
      accessKeyId: creds.AccessKeyId,
      secretAccessKey: creds.SecretAccessKey,
      sessionToken: creds.SessionToken,
      expirationMs: creds.Expiration
        ? creds.Expiration.getTime()
        : Date.now() + STS_SESSION_DURATION_SECONDS * 1000,
    };
  } catch (err) {
    throw mapAwsSdkError(err, "sts");
  } finally {
    sts.destroy();
  }
}
