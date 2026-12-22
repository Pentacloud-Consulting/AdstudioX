import { z } from "zod";

const FOLDER_NAME_REGEX = /^[^/\\\0]{1,128}$/;
const FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export const driveFolderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder name is required.")
  .max(128, "Folder name must be 128 characters or less.")
  .regex(FOLDER_NAME_REGEX, "Folder name cannot contain slashes.")
  .refine((v) => v !== "." && v !== "..", "Invalid folder name.");

export const driveFolderIdSchema = z
  .string()
  .trim()
  .regex(FOLDER_ID_REGEX, "Enter a valid Google Drive folder ID.");

export const driveFolderSettingsSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("auto_create"),
    folderName: driveFolderNameSchema,
  }),
  z.object({
    mode: z.literal("existing"),
    folderId: driveFolderIdSchema,
  }),
]);

export const drivePathMappingSchema = z.object({
  draftsFolder: driveFolderNameSchema,
  sentimentFolder: driveFolderNameSchema,
  reportsFolder: driveFolderNameSchema,
  datePartitioning: z.boolean(),
});

export const driveWritePipelineSchema = z.object({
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
});
