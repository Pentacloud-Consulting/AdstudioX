import { z } from "zod";

export const GCP_LOCATION_OPTIONS = [
  { value: "US", label: "Multi-Region · US" },
  { value: "EU", label: "Multi-Region · EU" },
  { value: "ASIA", label: "Multi-Region · ASIA" },
  { value: "us-central1", label: "Iowa · us-central1" },
  { value: "us-east1", label: "South Carolina · us-east1" },
  { value: "us-east4", label: "Northern Virginia · us-east4" },
  { value: "us-west1", label: "Oregon · us-west1" },
  { value: "us-west2", label: "Los Angeles · us-west2" },
  { value: "europe-west1", label: "Belgium · europe-west1" },
  { value: "europe-west2", label: "London · europe-west2" },
  { value: "europe-west3", label: "Frankfurt · europe-west3" },
  { value: "asia-south1", label: "Mumbai · asia-south1" },
  { value: "asia-southeast1", label: "Singapore · asia-southeast1" },
  { value: "asia-northeast1", label: "Tokyo · asia-northeast1" },
  { value: "australia-southeast1", label: "Sydney · australia-southeast1" },
] as const;

const ALLOWED_LOCATION_VALUES = [
  "US",
  "EU",
  "ASIA",
  "us-central1",
  "us-east1",
  "us-east4",
  "us-west1",
  "us-west2",
  "europe-west1",
  "europe-west2",
  "europe-west3",
  "asia-south1",
  "asia-southeast1",
  "asia-northeast1",
  "australia-southeast1",
] as const;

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
    "Use 6-30 lowercase letters, digits, or hyphens (must start with a letter)."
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
    "Use lowercase letters, numbers, hyphens, underscores, and dots."
  )
  .refine((val) => !val.includes(".."), "Bucket name cannot contain '..'.")
  .refine(
    (val) => !IPV4_REGEX.test(val),
    "Bucket name cannot be formatted as an IP address."
  );

export const gcpLocationSchema = z.enum(ALLOWED_LOCATION_VALUES, {
  error: "Select a valid GCS bucket location.",
});

export const gcpPrefixSchema = z
  .string()
  .trim()
  .max(128, "Prefix must be 128 characters or less.")
  .regex(PREFIX_REGEX, "Prefix contains invalid GCS object key characters.");

export const serviceAccountKeyJsonSchema = z
  .string()
  .trim()
  .min(40, "Paste or upload your service account JSON key.")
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
        message: 'JSON key must have "type": "service_account".',
      });
    }
    if (typeof obj.client_email !== "string" || !obj.client_email.includes("@")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'JSON key must include a valid "client_email".',
      });
    }
    if (
      typeof obj.private_key !== "string" ||
      !obj.private_key.includes("BEGIN PRIVATE KEY")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'JSON key must include a valid PEM "private_key".',
      });
    }
    if (typeof obj.project_id !== "string" || !obj.project_id.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'JSON key must include "project_id".',
      });
    }
  });

export const gcpStorageTypeSchema = z.enum(["gcs", "firestore"]).default("gcs");

export const firestoreDatabaseIdSchema = z
  .string()
  .trim()
  .max(64, "Firestore Database ID must be 64 characters or less.")
  .optional();

export const gcpConnectionFormSchema = z
  .discriminatedUnion("authMethod", [
    z.object({
      storageType: gcpStorageTypeSchema.optional(),
      authMethod: z.literal("grant_access"),
      projectId: gcpProjectIdSchema,
      bucketName: z.string().trim().default("adstudiox-firestore"),
      firestoreDatabaseId: firestoreDatabaseIdSchema,
      location: gcpLocationSchema,
      basePrefix: gcpPrefixSchema,
    }),
    z.object({
      storageType: gcpStorageTypeSchema.optional(),
      authMethod: z.literal("service_account_key"),
      projectId: gcpProjectIdSchema,
      bucketName: z.string().trim().default("adstudiox-firestore"),
      firestoreDatabaseId: firestoreDatabaseIdSchema,
      location: gcpLocationSchema,
      basePrefix: gcpPrefixSchema,
      serviceAccountKeyJson: serviceAccountKeyJsonSchema,
    }),
  ])
  .superRefine((data, ctx) => {
    if (data.storageType !== "firestore") {
      const check = gcpBucketNameSchema.safeParse(data.bucketName);
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bucketName"],
          message: check.error.issues[0]?.message ?? "Valid GCS bucket name is required.",
        });
      }
    }
  });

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
    batchSize: z
      .number()
      .int("Batch size must be a whole number.")
      .min(1, "Minimum batch size is 1.")
      .max(1000, "Maximum batch size is 1000."),
    retryCount: z
      .number()
      .int("Retry count must be a whole number.")
      .min(0, "Retry count cannot be negative.")
      .max(10, "Maximum retry count is 10."),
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
