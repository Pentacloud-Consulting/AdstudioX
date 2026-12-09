import { z } from "zod";

const DB_NAME_REGEX = /^[^/\\."$\s]{1,63}$/;
const COLLECTION_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const connectionUriSchema = z
  .string()
  .trim()
  .min(12, "Connection URI must be at least 12 characters.")
  .refine(
    (val) =>
      val.toLowerCase().startsWith("mongodb://") ||
      val.toLowerCase().startsWith("mongodb+srv://"),
    "URI must start with mongodb:// or mongodb+srv://"
  );

export const databaseNameSchema = z
  .string()
  .trim()
  .min(1, "Database name is required.")
  .max(63, "Database name must be 63 characters or less.")
  .regex(
    DB_NAME_REGEX,
    'No spaces or special characters (/ \\ . " $) allowed.'
  );

export const connectionFormSchema = z.object({
  uri: connectionUriSchema,
  dbName: databaseNameSchema,
});

export const collectionMappingSchema = z.object({
  postDrafts: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "1-64 alphanumeric, underscore, or hyphen chars."),
  sentimentScores: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "1-64 alphanumeric, underscore, or hyphen chars."),
  reports: z
    .string()
    .trim()
    .regex(COLLECTION_NAME_REGEX, "1-64 alphanumeric, underscore, or hyphen chars."),
});

export const writeSettingsSchema = z.object({
  writeDrafts: z.boolean(),
  writeSentiment: z.boolean(),
  writeReports: z.boolean(),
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
});
