import { NextResponse } from "next/server";

/**
 * Redacts MongoDB URIs, AWS credentials, GCP private keys, and Google OAuth tokens/codes.
 */
export function maskStorageSecrets(text: string): string {
  return text
    .replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://****:****@")
    .replace(/password=[^&\s]+/gi, "password=****")
    .replace(/\b(AKIA|ASIA)[A-Z0-9]{16}\b/g, "$1****************")
    .replace(
      /(secretAccessKey|secret_access_key|aws_secret_access_key|SecretAccessKey)[=:"'\s]+[^\s,"'}]+/gi,
      "$1=****"
    )
    .replace(
      /(X-Amz-Credential|X-Amz-Signature|X-Amz-Security-Token)=[^&\s]+/gi,
      "$1=****"
    )
    .replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      "-----BEGIN PRIVATE KEY-----****-----END PRIVATE KEY-----"
    )
    .replace(
      /"(private_key|private_key_id|refresh_token|access_token|client_secret)"\s*:\s*"[^"]*"/gi,
      '"$1":"****"'
    )
    .replace(/\bya29\.[A-Za-z0-9._-]+\b/g, "ya29.****")
    .replace(/\b1\/\/[A-Za-z0-9._-]+\b/g, "1//****")
    .replace(
      /(refresh_token|access_token|client_secret|code|code_verifier)=[^&\s]+/gi,
      "$1=****"
    );
}

export function buildJsonErrorResponse(
  code: string,
  statusCode: number,
  message: string
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message: maskStorageSecrets(message),
      },
    },
    { status: statusCode }
  );
}
