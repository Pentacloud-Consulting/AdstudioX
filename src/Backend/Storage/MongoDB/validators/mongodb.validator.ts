import { z } from "zod";

const COLLECTION_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const DB_NAME_REGEX = /^[^/\\."$\s]{1,63}$/;

export const mongoUriSchema = z
  .string()
  .trim()
  .min(12, "Connection URI is required.")
  .refine(
    (val) =>
      val.toLowerCase().startsWith("mongodb://") ||
      val.toLowerCase().startsWith("mongodb+srv://"),
    "Connection URI must start with mongodb:// or mongodb+srv://."
  );

export const dbNameSchema = z
  .string()
  .trim()
  .min(1, "Database name is required.")
  .max(63, "Database name must be at most 63 characters.")
  .regex(
    DB_NAME_REGEX,
    'Database name cannot contain spaces or / \\ . " $ characters.'
  );

export const connectInputSchema = z.object({
  uri: mongoUriSchema,
  dbName: dbNameSchema,
  collectionMapping: z
    .object({
      postDrafts: z.string().trim().regex(COLLECTION_NAME_REGEX, "Invalid post drafts collection name."),
      sentimentScores: z.string().trim().regex(COLLECTION_NAME_REGEX, "Invalid sentiment collection name."),
      reports: z.string().trim().regex(COLLECTION_NAME_REGEX, "Invalid reports collection name."),
    })
    .optional(),
});

export const testInputSchema = z.object({
  uri: mongoUriSchema.optional(),
  dbName: dbNameSchema.optional(),
});

export const collectionMappingSchema = z.object({
  postDrafts: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "Use 1-64 letters, numbers, underscores, or hyphens."),
  sentimentScores: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "Use 1-64 letters, numbers, underscores, or hyphens."),
  reports: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "Use 1-64 letters, numbers, underscores, or hyphens."),
});

export const writeSettingsSchema = z.object({
  writeDrafts: z.boolean(),
  writeSentiment: z.boolean(),
  writeReports: z.boolean(),
  batchSize: z.number().int().min(1).max(1000),
  retryCount: z.number().int().min(0).max(10),
});

export const collectionsUpdateSchema = z.object({
  collectionMapping: collectionMappingSchema.optional(),
  writeSettings: writeSettingsSchema.optional(),
});

export const logsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
