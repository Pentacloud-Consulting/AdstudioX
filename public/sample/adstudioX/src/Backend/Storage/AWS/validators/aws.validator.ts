import { z } from "zod";
import { ALLOWED_AWS_REGIONS } from "../config/constants";

const BUCKET_REGEX = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const ROLE_ARN_REGEX = /^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]{1,128}$/;
const ACCESS_KEY_REGEX = /^(?:AKIA|ASIA)[A-Z0-9]{16}$/;
const KMS_ARN_REGEX =
  /^arn:aws:kms:[a-z0-9-]+:\d{12}:(key|alias)\/[a-zA-Z0-9/_-]+$/;
const PREFIX_REGEX = /^[a-zA-Z0-9!_.*'()/-]{0,128}$/;

export const bucketNameSchema = z
  .string()
  .trim()
  .min(3, "Bucket name must be 3-63 characters.")
  .max(63, "Bucket name must be 3-63 characters.")
  .regex(
    BUCKET_REGEX,
    "Bucket name must use lowercase letters, numbers, dots, and hyphens."
  )
  .refine((val) => !val.includes(".."), "Bucket name cannot contain '..'.")
  .refine(
    (val) => !IPV4_REGEX.test(val),
    "Bucket name cannot be formatted as an IP address."
  );

export const awsRegionSchema = z.enum(ALLOWED_AWS_REGIONS, {
  error: "Select a supported AWS region.",
});

export const folderPrefixSchema = z
  .string()
  .trim()
  .max(128, "Prefix must be 128 characters or less.")
  .regex(PREFIX_REGEX, "Prefix contains invalid S3 key characters.");

export const roleArnSchema = z
  .string()
  .trim()
  .regex(
    ROLE_ARN_REGEX,
    "Role ARN must match arn:aws:iam::<12 digits>:role/<name>."
  );

export const accessKeyIdSchema = z
  .string()
  .trim()
  .regex(
    ACCESS_KEY_REGEX,
    "Access Key ID must match ^AKIA|ASIA[A-Z0-9]{16}$."
  );

export const secretAccessKeySchema = z
  .string()
  .trim()
  .min(24, "Secret Access Key must be at least 24 characters.")
  .max(128, "Secret Access Key is too long.");

export const awsStorageTypeSchema = z.enum(["s3", "dynamodb"]).default("s3");

export const dynamoTableNameSchema = z
  .string()
  .trim()
  .min(3, "DynamoDB table name must be 3-255 characters.")
  .max(255, "DynamoDB table name must be 3-255 characters.")
  .regex(/^[a-zA-Z0-9_.-]+$/, "Table name may contain letters, numbers, _, ., and -.");

const iamRoleConnectSchema = z.object({
  storageType: awsStorageTypeSchema.optional(),
  authMethod: z.literal("iam_role"),
  bucketName: bucketNameSchema.optional().default("adstudiox-dynamodb"),
  tableName: dynamoTableNameSchema.optional(),
  region: awsRegionSchema,
  basePrefix: folderPrefixSchema.default("adstudiox/"),
  roleArn: roleArnSchema,
});

const accessKeysConnectSchema = z.object({
  storageType: awsStorageTypeSchema.optional(),
  authMethod: z.literal("access_keys"),
  bucketName: bucketNameSchema.optional().default("adstudiox-dynamodb"),
  tableName: dynamoTableNameSchema.optional(),
  region: awsRegionSchema,
  basePrefix: folderPrefixSchema.default("adstudiox/"),
  accessKeyId: accessKeyIdSchema,
  secretAccessKey: secretAccessKeySchema,
});

export const awsConnectInputSchema = z.discriminatedUnion("authMethod", [
  iamRoleConnectSchema,
  accessKeysConnectSchema,
]);

export const awsTestInputSchema = z.union([
  iamRoleConnectSchema,
  accessKeysConnectSchema,
  z.object({
    useSaved: z.literal(true).optional(),
    storageType: awsStorageTypeSchema.optional(),
    bucketName: bucketNameSchema.optional(),
    tableName: dynamoTableNameSchema.optional(),
    region: awsRegionSchema.optional(),
    basePrefix: folderPrefixSchema.optional(),
  }),
]);

export const pathMappingSchema = z.object({
  basePrefix: folderPrefixSchema,
  draftsPrefix: folderPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Drafts prefix is required."
  ),
  sentimentPrefix: folderPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Sentiment prefix is required."
  ),
  reportsPrefix: folderPrefixSchema.refine(
    (v) => v.trim().length > 0,
    "Reports prefix is required."
  ),
});

export const writePipelineSchema = z
  .object({
    writeDrafts: z.boolean(),
    writeSentiment: z.boolean(),
    writeReports: z.boolean(),
    fileFormat: z.enum(["json", "jsonl"]),
    batchSize: z.number().int().min(1).max(1000),
    retryCount: z.number().int().min(0).max(10),
    sseMode: z.enum(["AES256", "aws:kms"]),
    kmsKeyArn: z.string().trim().max(256),
  })
  .superRefine((val, ctx) => {
    if (
      val.sseMode === "aws:kms" &&
      val.kmsKeyArn.length > 0 &&
      !KMS_ARN_REGEX.test(val.kmsKeyArn)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["kmsKeyArn"],
        message: "Enter a valid KMS Key ARN or leave blank for AWS-managed KMS.",
      });
    }
  });

export const pathsUpdateSchema = z.object({
  pathMapping: pathMappingSchema.optional(),
  writePipeline: writePipelineSchema.optional(),
});

export const logsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
