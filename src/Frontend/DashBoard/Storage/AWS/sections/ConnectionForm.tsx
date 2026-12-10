"use client";

import React from "react";
import CustomSelect from "../../CustomSelect";
import { Eye, EyeOff, Lock } from "lucide-react";
import type {
  AwsAuthMethod,
  AwsConnectionFormErrors,
  AwsStorageType,
} from "../types/aws.types";
import { AWS_REGION_OPTIONS } from "../validation/aws.schema";

interface ConnectionFormProps {
  storageType: AwsStorageType;
  authMethod: AwsAuthMethod;
  bucketName: string;
  tableName: string;
  region: string;
  basePrefix: string;
  roleArn: string;
  accessKeyId: string;
  secretAccessKey: string;
  showSecretKey: boolean;
  isConfigured: boolean;
  maskedBucket: string | null;
  maskedKeyHint: string | null;
  errors: AwsConnectionFormErrors;
  disabled: boolean;
  onStorageTypeChange: (val: AwsStorageType) => void;
  onBucketNameChange: (val: string) => void;
  onTableNameChange: (val: string) => void;
  onRegionChange: (val: string) => void;
  onBasePrefixChange: (val: string) => void;
  onRoleArnChange: (val: string) => void;
  onAccessKeyIdChange: (val: string) => void;
  onSecretAccessKeyChange: (val: string) => void;
  onToggleShowSecretKey: () => void;
}

export default function ConnectionForm({
  storageType,
  authMethod,
  bucketName,
  tableName,
  region,
  basePrefix,
  roleArn,
  accessKeyId,
  secretAccessKey,
  showSecretKey,
  isConfigured,
  maskedBucket,
  maskedKeyHint,
  errors,
  disabled,
  onStorageTypeChange,
  onBucketNameChange,
  onTableNameChange,
  onRegionChange,
  onBasePrefixChange,
  onRoleArnChange,
  onAccessKeyIdChange,
  onSecretAccessKeyChange,
  onToggleShowSecretKey,
}: ConnectionFormProps) {
  return (
    <div className="pt-5 space-y-4">
      {/* Storage Type Toggle */}
      <div>
        <span className="block text-xs font-semibold text-[#141210] mb-1.5">
          AWS Storage Target
        </span>
        <div className="grid grid-cols-2 gap-3 max-w-md">
          {(
            [
              { value: "s3", label: "Amazon S3 (Object Bucket)" },
              { value: "dynamodb", label: "Amazon DynamoDB (Table)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              onClick={() => onStorageTypeChange(opt.value)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                storageType === opt.value
                  ? "border-[#EA580C] bg-[#FFF9F4] text-[#EA580C]"
                  : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {storageType === "dynamodb" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="aws-dynamodb-table"
              className="block text-xs font-semibold text-[#141210] mb-1.5"
            >
              DynamoDB Table Name
            </label>
            <input
              id="aws-dynamodb-table"
              type="text"
              disabled={disabled}
              value={tableName}
              onChange={(e) => onTableNameChange(e.target.value)}
              placeholder="adstudiox_byos_records"
              className="w-full rounded-xl bg-white border border-stone-200 focus:border-[#EA580C] px-3.5 py-2.5 text-sm text-[#141210] outline-none"
            />
            {errors.tableName ? (
              <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
                {errors.tableName}
              </p>
            ) : (
              <p className="text-[11px] text-stone-500 mt-1">
                Partition key: workspaceId (String), Sort key: sk (String).
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="aws-region-select"
              className="block text-xs font-semibold text-[#141210] mb-1.5"
            >
              AWS Region
            </label>
            <CustomSelect
              id="aws-region-select"
              disabled={disabled}
              value={region}
              options={AWS_REGION_OPTIONS}
              onChange={onRegionChange}
              ariaLabel="AWS Region"
            />
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* S3 Bucket Name */}
        <div>
          <label
            htmlFor="aws-bucket-name"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            S3 Bucket Name
          </label>
          <input
            id="aws-bucket-name"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={bucketName}
            onChange={(e) => onBucketNameChange(e.target.value)}
            placeholder={
              isConfigured
                ? `${maskedBucket || "my-****-bucket"} (encrypted in vault)`
                : "e.g. acme-adstudiox-byos"
            }
            aria-invalid={Boolean(errors.bucketName)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.bucketName
                ? "border-red-400 focus:border-red-500 focus:bg-white"
                : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />
          {errors.bucketName && (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.bucketName}
            </p>
          )}
        </div>

        {/* AWS Region Dropdown */}
        <div>
          <label
            htmlFor="aws-region-select"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            AWS Region
          </label>
          <CustomSelect
            id="aws-region-select"
            disabled={disabled}
            value={region}
            options={AWS_REGION_OPTIONS}
            onChange={onRegionChange}
            ariaLabel="AWS Region"
          />
          {errors.region && (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.region}
            </p>
          )}
        </div>

        {/* Folder Prefix */}
        <div>
          <label
            htmlFor="aws-base-prefix"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            Folder Prefix (optional)
          </label>
          <input
            id="aws-base-prefix"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={basePrefix}
            onChange={(e) => onBasePrefixChange(e.target.value)}
            placeholder="adstudiox/"
            aria-invalid={Boolean(errors.basePrefix)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.basePrefix
                ? "border-red-400 focus:border-red-500 focus:bg-white"
                : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />
          {errors.basePrefix && (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.basePrefix}
            </p>
          )}
        </div>
      </div>
      )}

      {/* Mode-Specific Credential Fields */}
      {authMethod === "iam_role" ? (
        <div>
          <label
            htmlFor="aws-role-arn"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            IAM Role ARN
          </label>
          <input
            id="aws-role-arn"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={roleArn}
            onChange={(e) => onRoleArnChange(e.target.value)}
            placeholder={
              isConfigured && maskedKeyHint?.startsWith("arn:")
                ? `${maskedKeyHint} (saved in vault)`
                : "arn:aws:iam::123456789012:role/AdStudioX-S3-BYOS"
            }
            aria-invalid={Boolean(errors.roleArn)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.roleArn
                ? "border-red-400 focus:border-red-500 focus:bg-white"
                : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />
          {errors.roleArn ? (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.roleArn}
            </p>
          ) : (
            <p className="text-[11px] text-stone-400 mt-1 flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#EA580C]/70 shrink-0" />
              <span>
                Role ARN is encrypted at rest and verified with your server-pinned External ID.
              </span>
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="aws-access-key-id"
              className="block text-xs font-semibold text-[#141210] mb-1.5"
            >
              AWS Access Key ID
            </label>
            <input
              id="aws-access-key-id"
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              value={accessKeyId}
              onChange={(e) => onAccessKeyIdChange(e.target.value)}
              placeholder={
                isConfigured && maskedKeyHint && !maskedKeyHint.startsWith("arn:")
                  ? `${maskedKeyHint} (saved in vault)`
                  : "AKIAIOSFODNN7EXAMPLE"
              }
              aria-invalid={Boolean(errors.accessKeyId)}
              className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
                errors.accessKeyId
                  ? "border-red-400 focus:border-red-500 focus:bg-white"
                  : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
              }`}
            />
            {errors.accessKeyId && (
              <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
                {errors.accessKeyId}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="aws-secret-access-key"
              className="block text-xs font-semibold text-[#141210] mb-1.5"
            >
              AWS Secret Access Key
            </label>
            <div className="relative">
              <input
                id="aws-secret-access-key"
                name="aws-secret-field"
                type="text"
                autoComplete="off"
                data-lpignore="true"
                spellCheck={false}
                style={
                  showSecretKey
                    ? undefined
                    : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
                }
                disabled={disabled}
                value={secretAccessKey}
                onChange={(e) => onSecretAccessKeyChange(e.target.value)}
                placeholder={
                  isConfigured
                    ? "******************************** (encrypted in vault)"
                    : "Enter secret access key"
                }
                aria-invalid={Boolean(errors.secretAccessKey)}
                className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 pr-11 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
                  errors.secretAccessKey
                    ? "border-red-400 focus:border-red-500 focus:bg-white"
                    : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
                }`}
              />
              <button
                type="button"
                onClick={onToggleShowSecretKey}
                disabled={disabled}
                aria-label={
                  showSecretKey ? "Hide secret access key" : "Show secret access key"
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#EA580C] p-1 rounded-md cursor-pointer disabled:opacity-50"
              >
                {showSecretKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {errors.secretAccessKey && (
              <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
                {errors.secretAccessKey}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
