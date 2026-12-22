export type SharedObjectFormat = "json" | "jsonl";

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function chunkRecords<T>(items: T[], batchSize: number): T[][] {
  const safeSize = Math.max(1, batchSize);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

export function serializeRecordsForObject(
  items: Record<string, unknown>[],
  format: SharedObjectFormat
): { body: string; contentType: string } {
  if (format === "jsonl") {
    return {
      body: items.map((row) => JSON.stringify(row)).join("\n") + "\n",
      contentType: "application/x-ndjson",
    };
  }

  return {
    body: JSON.stringify(items.length === 1 ? items[0] : items, null, 2),
    contentType: "application/json",
  };
}

export function normalizeObjectPrefix(prefix: string): string {
  const collapsed = prefix
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/{2,}/g, "/");

  if (!collapsed) return "";
  return collapsed.endsWith("/") ? collapsed : `${collapsed}/`;
}

export function buildUtcDateObjectKey(params: {
  basePrefix: string;
  subPrefix: string;
  recordId: string;
  format: SharedObjectFormat;
  date?: Date;
}): string {
  const now = params.date ?? new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");

  const base = normalizeObjectPrefix(params.basePrefix);
  const sub = normalizeObjectPrefix(params.subPrefix);
  const safeId = params.recordId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = params.format === "jsonl" ? "jsonl" : "json";

  return `${base}${sub}${yyyy}/${mm}/${dd}/${safeId}.${ext}`;
}

export async function executeWithExponentialBackoff<T>(
  operation: () => Promise<T>,
  retryCount: number,
  baseDelayMs: number = 150
): Promise<{ result: T; attempts: number }> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      const result = await operation();
      return { result, attempts: attempt };
    } catch (err) {
      if (attempt > retryCount) {
        throw err;
      }
      await sleepMs(baseDelayMs * Math.pow(2, attempt - 1));
    }
  }
}
