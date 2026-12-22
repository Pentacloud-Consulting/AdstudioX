"use client";

import React, { useState } from "react";
import { BookOpen, Check, Copy } from "lucide-react";
import type { AwsSetupContext, AwsStorageType } from "../types/aws.types";

interface SetupGuideProps {
  storageType?: AwsStorageType;
  bucketName: string;
  tableName?: string;
  basePrefix: string;
  setupContext: AwsSetupContext;
}

export default function SetupGuide({
  storageType = "s3",
  bucketName,
  tableName,
  basePrefix,
  setupContext,
}: SetupGuideProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const safeBucket = bucketName.trim() || "your-adstudiox-byos-bucket";
  const safeTable = tableName?.trim() || "adstudiox_byos_records";
  const cleanPrefix = (basePrefix.trim() || "adstudiox/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  const prefixWithSlash = cleanPrefix ? `${cleanPrefix}/` : "";

  const iamPolicyJson = JSON.stringify(
    storageType === "dynamodb"
      ? {
          Version: "2012-10-17",
          Statement: [
            {
              Sid: "AdStudioXDynamoDbTableAccess",
              Effect: "Allow",
              Action: [
                "dynamodb:DescribeTable",
                "dynamodb:PutItem",
                "dynamodb:BatchWriteItem",
              ],
              Resource: `arn:aws:dynamodb:*:*:table/${safeTable}`,
            },
          ],
        }
      : {
          Version: "2012-10-17",
          Statement: [
            {
              Sid: "AdStudioXBucketLocateAndList",
              Effect: "Allow",
              Action: ["s3:GetBucketLocation", "s3:ListBucket"],
              Resource: `arn:aws:s3:::${safeBucket}`,
              Condition: prefixWithSlash
                ? {
                    StringLike: {
                      "s3:prefix": [`${prefixWithSlash}*`],
                    },
                  }
                : undefined,
            },
            {
              Sid: "AdStudioXWriteScopedPrefix",
              Effect: "Allow",
              Action: ["s3:PutObject", "s3:DeleteObject"],
              Resource: `arn:aws:s3:::${safeBucket}/${prefixWithSlash}*`,
            },
          ],
        },
    null,
    2
  );

  const trustPolicyJson = JSON.stringify(
    {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: {
            AWS: `arn:aws:iam::${setupContext.platformAccountId}:root`,
          },
          Action: "sts:AssumeRole",
          Condition: {
            StringEquals: {
              "sts:ExternalId":
                setupContext.externalId || "<generated-external-id>",
            },
          },
        },
      ],
    },
    null,
    2
  );

  const bucketTlsPolicyJson = JSON.stringify(
    {
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "DenyInsecureTransport",
          Effect: "Deny",
          Principal: "*",
          Action: "s3:*",
          Resource: [
            `arn:aws:s3:::${safeBucket}`,
            `arn:aws:s3:::${safeBucket}/*`,
          ],
          Condition: {
            Bool: { "aws:SecureTransport": "false" },
          },
        },
      ],
    },
    null,
    2
  );

  const copySnippet = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <section
      aria-label="AWS S3 setup guide"
      className="py-7"
    >
      <div className="pb-4 border-b border-orange-100">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Setup Guide</span>
        </span>
        <h2 className="text-base font-semibold text-[#141210] mt-1">
          Step-by-Step AWS IAM &amp; S3 Configuration
        </h2>
        <p className="text-xs text-stone-500 mt-0.5">
          Follow these 4 steps in your AWS Console to grant least-privilege BYOS write access.
        </p>
      </div>

      <div className="space-y-4 pt-5">
        <div className="space-y-4">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4">
            <h3 className="text-xs font-semibold text-[#141210] mb-1">
              1. Create S3 Bucket &amp; Enable Block Public Access
            </h3>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              Create an S3 bucket in your chosen region with{" "}
              <strong className="text-[#141210]">Block all public access</strong>{" "}
              enabled and default encryption (SSE-S3 or SSE-KMS) turned on.
            </p>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                2. Least-Privilege IAM Permissions Policy
              </h3>
              <button
                type="button"
                onClick={() => void copySnippet("iam-policy", iamPolicyJson)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "iam-policy" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {iamPolicyJson}
            </pre>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                3. IAM Role Trust Policy (with ExternalId)
              </h3>
              <button
                type="button"
                onClick={() => void copySnippet("trust-policy", trustPolicyJson)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "trust-policy" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {trustPolicyJson}
            </pre>
          </div>

          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                4. Bucket Policy (Enforce HTTPS / TLS)
              </h3>
              <button
                type="button"
                onClick={() =>
                  void copySnippet("bucket-policy", bucketTlsPolicyJson)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "bucket-policy" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {bucketTlsPolicyJson}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
