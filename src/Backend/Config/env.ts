import path from "path";

export type InstagramLoginFlow =
  | "facebook_login"
  | "instagram_login"
  | "unified_login";

const SUPPORTED_META_VERSION = "v27.0";

export function getMongoConfig(): { uri: string | null; dbName: string } {
  const uri = process.env.MONGODB_URI?.trim() || null;
  const dbName = process.env.MONGODB_DB_NAME?.trim() || "adstudioX";
  return { uri, dbName };
}

export function getTokenEncryptionSecret(): string {
  const secret = process.env.TOKEN_ENCRYPTION_KEY?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be set in production to encrypt Meta access tokens."
    );
  }
  return (
    process.env.ADSTUDIOX_SESSION_SECRET?.trim() ||
    "adstudiox-dev-token-encryption-key-change-in-production"
  );
}

export function getMediaSigningSecret(): string {
  const secret = process.env.MEDIA_SIGNING_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "MEDIA_SIGNING_SECRET must be set in production for signed media delivery."
    );
  }
  return (
    process.env.ADSTUDIOX_SESSION_SECRET?.trim() ||
    "adstudiox-dev-media-signing-secret-change-in-production"
  );
}

export function getMediaStorageDir(): string {
  const custom = process.env.MEDIA_STORAGE_DIR?.trim();
  if (custom) return path.resolve(custom);
  return path.join(process.cwd(), ".adstudiox-storage", "media");
}

export function getPublicAppOrigin(requestOrigin?: string): string {
  const configured = process.env.APP_PUBLIC_URL?.trim();
  if (configured) {
    const cleanConfigured = configured.replace(/\/+$/, "");
    // If APP_PUBLIC_URL is localhost but the request came via a public/tunnel origin, prefer requestOrigin
    const isConfiguredLocal =
      cleanConfigured.includes("localhost") ||
      cleanConfigured.includes("127.0.0.1");
    if (isConfiguredLocal && requestOrigin && !requestOrigin.includes("localhost")) {
      return requestOrigin.replace(/\/+$/, "");
    }
    return cleanConfigured;
  }
  if (requestOrigin) {
    return requestOrigin.replace(/\/+$/, "");
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    const cleanHost = vercelHost.replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return `https://${cleanHost}`;
  }
  return "http://localhost:3000";
}

export function getMetaGraphVersion(): string {
  const configured =
    process.env.META_GRAPH_VERSION?.trim() || SUPPORTED_META_VERSION;
  if (configured !== SUPPORTED_META_VERSION) {
    throw new Error(
      `Unsupported META_GRAPH_VERSION "${configured}". Required version is "${SUPPORTED_META_VERSION}".`
    );
  }
  return SUPPORTED_META_VERSION;
}

export function getMetaWebhookVerifyToken(): string {
  const configured = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
  if (configured) return configured;
  return "adstudiox_meta_webhook_verify_2026";
}
