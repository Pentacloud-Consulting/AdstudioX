import { z } from "zod";

export const AWS_REGION_OPTIONS = [
  { value: "us-east-1", label: "US East (N. Virginia) · us-east-1" },
  { value: "us-east-2", label: "US East (Ohio) · us-east-2" },
  { value: "us-west-1", label: "US West (N. California) · us-west-1" },
  { value: "us-west-2", label: "US West (Oregon) · us-west-2" },
  { value: "ap-south-1", label: "Asia Pacific (Mumbai) · ap-south-1" },
  { value: "ap-southeast-1", label: "Asia Pacific (Singapore) · ap-southeast-1" },
  { value: "ap-southeast-2", label: "Asia Pacific (Sydney) · ap-southeast-2" },
  { value: "ap-northeast-1", label: "Asia Pacific (Tokyo) · ap-northeast-1" },
  { value: "eu-west-1", label: "Europe (Ireland) · eu-west-1" },
  { value: "eu-west-2", label: "Europe (London) · eu-west-2" },
  { value: "eu-central-1", label: "Europe (Frankfurt) · eu-central-1" },
  { value: "ca-central-1", label: "Canada (Central) · ca-central-1" },
  { value: "sa-east-1", label: "South America (São Paulo) · sa-east-1" },
] as const;

const ALLOWED_REGION_VALUES = [
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "ap-south-1",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-northeast-1",
  "eu-west-1",
  "eu-west-2",
  "eu-central-1",
  "ca-central-1",
  "sa-east-1",
] as const;

const BUCKET_REGEX = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const ROLE_ARN_REGEX = /^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]{1,128}$/;
const ACCESS_KEY_REGEX = /^(?:AKIA|ASIA)[A-Z0-9]{16}$/;
const PREFIX_REGEX = /^[a-zA-Z0-9!_.*'()/-]{0,128}$/;
const KMS_ARN_REGEX =
  /^arn:aws:kms:[a-z0-9-]+:\d{12}:(key|alias)\/[a-zA-Z0-9/_-]+$/;

export const bucketNameSchema = z
  .string()
  .trim()
  .min(3, "Bucket name must be 3-63 characters.")
  .max(63, "Bucket name must be 3-63 characters.")
  .regex(
    BUCKET_REGEX,
    "Use lowercase letters, numbers, dots, and hyphens only."
  )
  .refine((val) => !val.includes(".."), "Bucket name cannot contain '..'.")
  .refine(
    (val) => !IPV4_REGEX.test(val),
    "Bucket name cannot be formatted as an IP address."
  );

export const awsRegionSchema = z.enum(ALLOWED_REGION_VALUES, {
  error: "Select a valid AWS region.",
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
  .min(3, "Table name must be 3-255 characters.")
  .max(255, "Table name must be 3-255 characters.")
  .regex(/^[a-zA-Z0-9_.-]+$/, "Table name may use letters, numbers, _, ., and -.");

export const awsConnectionFormSchema = z
  .discriminatedUnion("authMethod", [
    z.object({
      storageType: awsStorageTypeSchema.optional(),
      authMethod: z.literal("iam_role"),
      bucketName: z.string().trim().default("adstudiox-dynamodb"),
      tableName: z.string().trim().optional(),
      region: awsRegionSchema,
      basePrefix: folderPrefixSchema,
      roleArn: roleArnSchema,
    }),
    z.object({
      storageType: awsStorageTypeSchema.optional(),
      authMethod: z.literal("access_keys"),
      bucketName: z.string().trim().default("adstudiox-dynamodb"),
      tableName: z.string().trim().optional(),
      region: awsRegionSchema,
      basePrefix: folderPrefixSchema,
      accessKeyId: accessKeyIdSchema,
      secretAccessKey: secretAccessKeySchema,
    }),
  ])
  .superRefine((data, ctx) => {
    if (data.storageType === "dynamodb") {
      const check = dynamoTableNameSchema.safeParse(data.tableName ?? "");
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tableName"],
          message: check.error.issues[0]?.message ?? "DynamoDB table name is required.",
        });
      }
    } else {
      const check = bucketNameSchema.safeParse(data.bucketName);
      if (!check.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bucketName"],
          message: check.error.issues[0]?.message ?? "Valid S3 bucket name is required.",
        });
      }
    }
  });

export const awsPathMappingSchema = z.object({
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

export const awsWritePipelineSchema = z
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
