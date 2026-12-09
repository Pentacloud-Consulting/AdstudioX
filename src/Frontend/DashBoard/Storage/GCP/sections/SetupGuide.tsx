"use client";

import React, { useState } from "react";
import { BookOpen, Check, Copy } from "lucide-react";
import type {
  GcpSetupContext,
  GcpStorageType,
  GcsEncryptionMode,
} from "../types/gcp.types";

interface SetupGuideProps {
  storageType?: GcpStorageType;
  projectId: string;
  bucketName: string;
  location: string;
  basePrefix: string;
  encryptionMode: GcsEncryptionMode;
  kmsKeyName: string;
  setupContext: GcpSetupContext;
}

export default function SetupGuide({
  storageType = "gcs",
  projectId,
  bucketName,
  location,
  basePrefix,
  encryptionMode,
  kmsKeyName,
  setupContext,
}: SetupGuideProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const safeProject = projectId.trim() || "your-gcp-project-id";
  const safeBucket = bucketName.trim() || "your-adstudiox-gcs-bucket";
  const safeLocation = location.trim() || "US";
  const cleanPrefix = (basePrefix.trim() || "adstudiox/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  const prefixWithSlash = cleanPrefix ? `${cleanPrefix}/` : "";
  const token = setupContext.verificationToken || "<verification-token>";
  const saEmail = setupContext.platformServiceAccountEmail;

  const createBucketCmd = `gcloud storage buckets create gs://${safeBucket} \\
  --project=${safeProject} \\
  --location=${safeLocation} \\
  --uniform-bucket-level-access \\
  --public-access-prevention=enforced`;

  const labelCmd = `gcloud storage buckets update gs://${safeBucket} \\
  --update-labels=adstudiox-verify=${token}`;

  const iamGrantCmd =
    storageType === "firestore"
      ? `gcloud projects add-iam-policy-binding ${safeProject} \\
  --member="serviceAccount:${saEmail}" \\
  --role="roles/datastore.user"`
      : `gcloud storage buckets add-iam-policy-binding gs://${safeBucket} \\
  --member="serviceAccount:${saEmail}" \\
  --role="roles/storage.objectCreator" \\
  --condition="expression=resource.name.startsWith('projects/_/buckets/${safeBucket}/objects/${prefixWithSlash}'),title=AdStudioXPrefixScope"

# Grant legacyBucketReader (for Head/Metadata & ownership label verification):
gcloud storage buckets add-iam-policy-binding gs://${safeBucket} \\
  --member="serviceAccount:${saEmail}" \\
  --role="roles/storage.legacyBucketReader"`;

  const cmekCmd = `gcloud kms keys add-iam-policy-binding ${
    kmsKeyName.trim() || "YOUR_KEY_NAME"
  } \\
  --location=${safeLocation.toLowerCase()} \\
  --keyring=YOUR_KEYRING \\
  --member="serviceAccount:${saEmail}" \\
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"`;

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <section
      aria-label="Google Cloud Storage setup guide"
      className="py-7"
    >
      <div className="pb-4 border-b border-orange-100">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Setup Guide</span>
        </span>
        <h2 className="text-base font-semibold text-[#141210] mt-1">
          Step-by-Step GCP Bucket &amp; IAM Setup
        </h2>
        <p className="text-xs text-stone-500 mt-0.5">
          Commands auto-fill from your inputs above. Console paths are included for GUI setup.
        </p>
      </div>

      <div className="space-y-4 pt-5">
        <div className="space-y-4">
          {/* Step 1 */}
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                1. Create Private Bucket (Uniform Access + PAP)
              </h3>
              <button
                type="button"
                onClick={() => void copyText("create-bucket", createBucketCmd)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "create-bucket" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy gcloud</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-stone-500">
              Console: Cloud Storage → Buckets → Create → Enable{" "}
              <strong className="text-[#141210]">Enforce public access prevention</strong> &amp;{" "}
              <strong className="text-[#141210]">Uniform access control</strong>.
            </p>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {createBucketCmd}
            </pre>
          </div>

          {/* Step 2 */}
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                2. Add Ownership Verification Label
              </h3>
              <button
                type="button"
                onClick={() => void copyText("verify-label", labelCmd)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "verify-label" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy gcloud</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-stone-500">
              Console: Bucket Details → Labels → Add label key{" "}
              <code className="text-[#EA580C]">adstudiox-verify</code> with value{" "}
              <code className="text-[#EA580C]">{token}</code>.
            </p>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {labelCmd}
            </pre>
          </div>
        </div>

        <div className="space-y-4">
          {/* Step 3 */}
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                3. Grant Prefix-Scoped Least-Privilege IAM Roles
              </h3>
              <button
                type="button"
                onClick={() => void copyText("iam-grant", iamGrantCmd)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "iam-grant" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy gcloud</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-stone-500">
              Console: Bucket → Permissions → Grant Access → Paste{" "}
              <code className="text-[#141210]">{saEmail}</code> with{" "}
              <strong>Storage Object Creator</strong> scoped to{" "}
              <code className="text-[#EA580C]">{prefixWithSlash || "*"}</code>.
            </p>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {iamGrantCmd}
            </pre>
          </div>

          {/* Step 4 (CMEK) */}
          <div className="rounded-xl bg-[#FFFBF7] border border-orange-100 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#141210]">
                4. {encryptionMode === "cmek" ? "Required for CMEK: " : "Optional (CMEK): "}
                Grant Cloud KMS Encrypter/Decrypter
              </h3>
              <button
                type="button"
                onClick={() => void copyText("cmek-grant", cmekCmd)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-orange-200 text-[11px] font-semibold text-[#EA580C] cursor-pointer"
              >
                {copiedId === "cmek-grant" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy gcloud</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-stone-500">
              Console: Security → Key Management → Select Key → Permissions → Add{" "}
              <strong>Cloud KMS CryptoKey Encrypter/Decrypter</strong>.
            </p>
            <pre className="rounded-lg bg-[#141210] text-stone-100 p-3 text-[11px] overflow-x-auto leading-relaxed">
              {cmekCmd}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
