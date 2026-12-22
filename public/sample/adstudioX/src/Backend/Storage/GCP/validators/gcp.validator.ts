import { z } from "zod";
import { ALLOWED_GCP_LOCATIONS } from "../config/constants";

const BUCKET_REGEX = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const PROJECT_ID_REGEX = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const PREFIX_REGEX = /^[a-zA-Z0-9!_.*'()/-]{0,128}$/;
const CLOUD_KMS_KEY_REGEX =
  /^projects\/[a-z][a-z0-9-]{4,29}\/locations\/[a-z0-9-]+\/keyRings\/[a-zA-Z0-9_-]+\/cryptoKeys\/[a-zA-Z0-9_-]+$/;

export const gcpProjectIdSchema = z
  .string()
  .trim()
  .min(6, "Project ID must be 6-30 characters.")
  .max(30, "Project ID must be 6-30 characters.")
  .regex(
    PROJECT_ID_REGEX,
    "Project ID must start with a lowercase letter and use only lowercase letters, digits, and hyphens."
  );

export const gcpBucketNameSchema = z
  .string()
  .trim()
  .min(3, "Bucket name must be 3-63 characters.")
  .max(63, "Bucket name must be 3-63 characters.")
  .refine(
    (val) =>
      !val.toLowerCase().startsWith("http://") &&
      !val.toLowerCase().startsWith("https://") &&
      !val.toLowerCase().startsWith("gs://") &&
      !val.includes("/"),
    "Enter a bucket name only, not a URL or gs:// path."
  )
  .refine(
    (val) =>
      !val.toLowerCase().startsWith("goog") &&
      !val.toLowerCase().includes("google") &&
      !val.toLowerCase().includes("g00gle"),
    'Bucket names cannot start with "goog" or contain "google".'
  )
  .regex(
    BUCKET_REGEX,
    "Bucket name must use lowercase letters, numbers, hyphens, underscores, and dots."
  )
  .refine((val) => !val.includes(".."), "Bucket name cannot contain '..'.")
  .refine(
    (val) => !IPV4_REGEX.test(val),
    "Bucket name cannot be formatted as an IP address."
  );

export const gcpLocationSchema = z.enum(ALLOWED_GCP_LOCATIONS, {
  error: "Select a supported GCS location.",
});

export const gcpPrefixSchema = z
  .string()
  .trim()
  .max(128, "Prefix must be 128 characters or less.")
  .regex(PREFIX_REGEX, "Prefix contains invalid GCS object key characters.");

export const serviceAccountKeyJsonSchema = z
  .string()
  .trim()
  .min(40, "Service account JSON key is required.")
  .superRefine((raw, ctx) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Service account key must be valid JSON.",
      });
      return;
    }

    if (typeof parsed !== "object" || parsed === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Service account key must be a JSON object.",
      });
      return;
    }

    const obj = parsed as Record<string, unknown>;
    if (obj.type !== "service_account") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Service account JSON must have "type": "service_account".',
      });
    }
    if (typeof obj.client_email !== "string" || !obj.client_email.includes("@")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Service account JSON must include a valid "client_email".',
      });
    }
    if (
      typeof obj.private_key !== "string" ||
      !obj.private_key.includes("BEGIN PRIVATE KEY")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Service account JSON must include a valid PEM "private_key".',
      });
    }
    if (typeof obj.project_id !== "string" || !obj.project_id.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Service account JSON must include "project_id".',
      });
    }
  });

export const gcpStorageTypeSchema = z.enum(["gcs", "firestore"]).default("gcs");

export const firestoreDatabaseIdSchema = z
  .string()
  .trim()
  .max(64, "Firestore Database ID must be 64 characters or less.")
  .optional();

const grantAccessSchema = z.object({
  storageType: gcpStorageTypeSchema.optional(),
  authMethod: z.literal("grant_access"),
  projectId: gcpProjectIdSchema,
  bucketName: gcpBucketNameSchema.optional().default("adstudiox-firestore"),
  firestoreDatabaseId: firestoreDatabaseIdSchema,
  location: gcpLocationSchema,
  basePrefix: gcpPrefixSchema.default("adstudiox/"),
});

const serviceAccountKeySchema = z.object({
  storageType: gcpStorageTypeSchema.optional(),
  authMethod: z.literal("service_account_key"),
  projectId: gcpProjectIdSchema,
  bucketName: gcpBucketNameSchema.optional().default("adstudiox-firestore"),
  firestoreDatabaseId: firestoreDatabaseIdSchema,
  location: gcpLocationSchema,
  basePrefix: gcpPrefixSchema.default("adstudiox/"),
  serviceAccountKeyJson: serviceAccountKeyJsonSchema,
});

export const gcpConnectInputSchema = z.discriminatedUnion("authMethod", [
  grantAccessSchema,
  serviceAccountKeySchema,
]);

export const gcpTestInputSchema = z.union([
  grantAccessSchema,
  serviceAccountKeySchema,
  z.object({
    useSaved: z.literal(true).optional(),
    storageType: gcpStorageTypeSchema.optional(),
    firestoreDatabaseId: firestoreDatabaseIdSchema,
    location: gcpLocationSchema.optional(),
    basePrefix: gcpPrefixSchema.optional(),
  }),
]);

export const gcpPathMappingSchema = z.object({
  basePrefix: gcpPrefixSchema,
  draftsPrefix: gcpPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Drafts prefix is required."
  ),
  sentimentPrefix: gcpPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Sentiment prefix is required."
  ),
  reportsPrefix: gcpPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Reports prefix is required."
  ),
});

export const gcpWritePipelineSchema = z
  .object({
    writeDrafts: z.boolean(),
    writeSentiment: z.boolean(),
    writeReports: z.boolean(),
    fileFormat: z.enum(["json", "jsonl"]),
    batchSize: z.number().int().min(1).max(1000),
    retryCount: z.number().int().min(0).max(10),
    encryptionMode: z.enum(["google_managed", "cmek"]),
    kmsKeyName: z.string().trim().max(256),
  })
  .superRefine((val, ctx) => {
    if (
      val.encryptionMode === "cmek" &&
      val.kmsKeyName.length > 0 &&
      !CLOUD_KMS_KEY_REGEX.test(val.kmsKeyName)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["kmsKeyName"],
        message:
          "Enter a valid Cloud KMS key resource name (projects/.../locations/.../keyRings/.../cryptoKeys/...).",
      });
    }
  });

export const gcpPathsUpdateSchema = z.object({
  pathMapping: gcpPathMappingSchema.optional(),
  writePipeline: gcpWritePipelineSchema.optional(),
});

export const gcpLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
