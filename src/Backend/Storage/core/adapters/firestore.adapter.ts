import { Firestore } from "@google-cloud/firestore";
import { getGcpPublicMetadata } from "../../GCP/models/connector.model";
import { chunkRecords } from "../../shared/writer.util";
import { getDecryptedSessionCredentials } from "../session-vault";
import type {
  BatchWriteItem,
  HealthResult,
  PayloadKind,
  StorageAdapter,
  StoragePayload,
  TestResult,
  WriteMeta,
  WriteResult,
} from "../storage.types";
import { StorageError } from "../storage.types";

const FIRESTORE_MAX_BATCH_SIZE = 500;

const firestorePool = new Map<
  string,
  { client: Firestore; fingerprint: string }
>();

function createFirestoreClient(params: {
  projectId: string;
  databaseId?: string;
  authMethod: "grant_access" | "service_account_key";
  serviceAccountJson?: string;
}): Firestore {
  const settings: ConstructorParameters<typeof Firestore>[0] = {
    projectId: params.projectId,
    databaseId: params.databaseId?.trim() || "(default)",
  };

  if (params.authMethod === "service_account_key" && params.serviceAccountJson) {
    const parsed = JSON.parse(params.serviceAccountJson) as {
      client_email?: string;
      private_key?: string;
    };
    if (!parsed.client_email || !parsed.private_key) {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "firestore",
        message: "Service account JSON is missing client_email or private_key.",
      });
    }
    settings.credentials = {
      client_email: parsed.client_email,
      private_key: parsed.private_key,
    };
  }

  return new Firestore(settings);
}

function normalizeCollectionName(prefix: string, fallback: string): string {
  const cleaned = prefix.replace(/^\/+|\/+$/g, "").replace(/\//g, "_");
  return cleaned || fallback;
}

export async function testFirestoreConnectionChecks(params: {
  authMethod: "grant_access" | "service_account_key";
  projectId: string;
  databaseId?: string;
  serviceAccountJson?: string;
}): Promise<TestResult> {
  const startedAt = Date.now();
  const client = createFirestoreClient(params);

  try {
    await client.collection("adstudiox_health").limit(1).get();
    const latencyMs = Date.now() - startedAt;
    return {
      ok: true,
      provider: "firestore",
      latencyMs,
      message: `Verified Firestore access on project "${params.projectId}".`,
      checks: [
        {
          name: "Credentials / IAM",
          passed: true,
          message:
            params.authMethod === "grant_access"
              ? "Platform service account authorized."
              : "Service account JSON key accepted.",
        },
        {
          name: "Firestore Query",
          passed: true,
          message: `Database "${params.databaseId?.trim() || "(default)"}" reachable.`,
        },
      ],
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Firestore connection check failed.";
    throw new StorageError({
      code:
        msg.includes("PERMISSION_DENIED") || msg.includes("UNAUTHENTICATED")
          ? "AUTH_FAILED"
          : "WRITE_FAILED",
      provider: "firestore",
      message: msg,
    });
  } finally {
    await client.terminate().catch(() => {});
  }
}

export class FirestoreStorageAdapter implements StorageAdapter {
  public readonly provider = "firestore" as const;

  constructor(private readonly workspaceId: string) {}

  private async getClient(): Promise<Firestore> {
    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "firestore"
    );
    if (cred.provider !== "firestore" && cred.provider !== "gcs") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "firestore",
        message: "Invalid GCP Firestore credential payload.",
      });
    }

    const pooled = firestorePool.get(this.workspaceId);
    if (pooled && pooled.fingerprint === cred.fingerprint) {
      return pooled.client;
    }

    if (pooled) {
      await pooled.client.terminate().catch(() => {});
    }

    const client = createFirestoreClient({
      projectId: cred.projectId,
      databaseId: cred.firestoreDatabaseId,
      authMethod: cred.authMethod,
      serviceAccountJson: cred.serviceAccountJson,
    });
    firestorePool.set(this.workspaceId, {
      client,
      fingerprint: cred.fingerprint,
    });
    return client;
  }

  private async resolveCollectionName(kind: PayloadKind): Promise<string> {
    const meta = await getGcpPublicMetadata(this.workspaceId);
    const mapping = meta?.pathMapping;
    if (kind === "draft") {
      return normalizeCollectionName(mapping?.draftsPrefix ?? "drafts", "drafts");
    }
    if (kind === "sentiment") {
      return normalizeCollectionName(
        mapping?.sentimentPrefix ?? "sentiment",
        "sentiment"
      );
    }
    return normalizeCollectionName(mapping?.reportsPrefix ?? "reports", "reports");
  }

  public async testConnection(): Promise<TestResult> {
    const cred = await getDecryptedSessionCredentials(
      this.workspaceId,
      "firestore"
    );
    if (cred.provider !== "firestore" && cred.provider !== "gcs") {
      throw new StorageError({
        code: "INVALID_CONFIG",
        provider: "firestore",
        message: "Invalid GCP Firestore credential payload.",
      });
    }
    return testFirestoreConnectionChecks({
      authMethod: cred.authMethod,
      projectId: cred.projectId,
      databaseId: cred.firestoreDatabaseId,
      serviceAccountJson: cred.serviceAccountJson,
    });
  }

  public async write(
    kind: PayloadKind,
    payload: StoragePayload,
    meta: WriteMeta
  ): Promise<WriteResult> {
    const results = await this.writeBatch(kind, [{ payload, meta }]);
    return results[0];
  }

  public async writeBatch(
    kind: PayloadKind,
    items: BatchWriteItem[]
  ): Promise<WriteResult[]> {
    if (items.length === 0) return [];
    const startedAt = Date.now();
    const gcpMeta = await getGcpPublicMetadata(this.workspaceId);
    const pipeline = gcpMeta?.writePipeline;
    if (
      (kind === "draft" && pipeline && !pipeline.writeDrafts) ||
      (kind === "sentiment" && pipeline && !pipeline.writeSentiment) ||
      (kind === "report" && pipeline && !pipeline.writeReports)
    ) {
      return items.map((entry) => ({
        ok: true,
        provider: "firestore",
        kind,
        id: entry.meta.id,
        skipped: true,
        reason: `${kind} streaming is disabled in write pipeline settings.`,
        attempts: 0,
        latencyMs: 0,
      }));
    }

    const client = await this.getClient();
    const collectionName = await this.resolveCollectionName(kind);
    const collectionRef = client.collection(collectionName);
    const chunks = chunkRecords(items, FIRESTORE_MAX_BATCH_SIZE);

    try {
      for (const chunk of chunks) {
        const batch = client.batch();
        for (const entry of chunk) {
          // Deterministic doc ID ensures idempotency across retries
          const docId = `${entry.meta.workspaceId}_${kind}_${entry.meta.id}`.replace(
            /\//g,
            "_"
          );
          const docRef = collectionRef.doc(docId);
          batch.set(
            docRef,
            {
              ...entry.payload,
              id: entry.meta.id,
              workspaceId: entry.meta.workspaceId,
              kind,
              writtenAt: entry.meta.timestamp ?? new Date().toISOString(),
            },
            { merge: true }
          );
        }
        await batch.commit();
      }
    } catch (err) {
      throw new StorageError({
        code: "WRITE_FAILED",
        provider: "firestore",
        message:
          err instanceof Error
            ? err.message
            : "Firestore batched write failed.",
        retryable: true,
      });
    }

    const latencyMs = Date.now() - startedAt;
    return items.map((entry) => ({
      ok: true,
      provider: "firestore",
      kind,
      id: entry.meta.id,
      destination: collectionName,
      attempts: 1,
      latencyMs,
    }));
  }

  public async health(): Promise<HealthResult> {
    try {
      const res = await this.testConnection();
      return {
        ok: res.ok,
        provider: "firestore",
        status: res.ok ? "healthy" : "error",
        latencyMs: res.latencyMs,
        checkedAt: new Date().toISOString(),
        message: res.message,
      };
    } catch (err) {
      return {
        ok: false,
        provider: "firestore",
        status: "error",
        latencyMs: null,
        checkedAt: new Date().toISOString(),
        message:
          err instanceof Error ? err.message : "Firestore health check failed.",
      };
    }
  }

  public async close(): Promise<void> {
    const pooled = firestorePool.get(this.workspaceId);
    if (pooled) {
      await pooled.client.terminate().catch(() => {});
      firestorePool.delete(this.workspaceId);
    }
  }
}
