"use client";

import CustomSelect from "../../CustomSelect";

import React, { useRef, useState } from "react";
import { Check, Copy, Lock, ShieldCheck, Upload } from "lucide-react";
import type {
  GcpAuthMethod,
  GcpConnectionFormErrors,
  GcpSetupContext,
  GcpStorageType,
} from "../types/gcp.types";
import { GCP_LOCATION_OPTIONS } from "../validation/gcp.schema";

interface ConnectionFormProps {
  storageType: GcpStorageType;
  authMethod: GcpAuthMethod;
  projectId: string;
  bucketName: string;
  firestoreDatabaseId: string;
  location: string;
  basePrefix: string;
  serviceAccountKeyJson: string;
  setupContext: GcpSetupContext;
  isConfigured: boolean;
  maskedBucket: string | null;
  maskedProject: string | null;
  maskedKeyHint: string | null;
  errors: GcpConnectionFormErrors;
  disabled: boolean;
  onStorageTypeChange: (val: GcpStorageType) => void;
  onProjectIdChange: (val: string) => void;
  onBucketNameChange: (val: string) => void;
  onFirestoreDatabaseIdChange: (val: string) => void;
  onLocationChange: (val: string) => void;
  onBasePrefixChange: (val: string) => void;
  onServiceAccountKeyJsonChange: (val: string) => void;
}

export default function ConnectionForm({
  storageType,
  authMethod,
  projectId,
  bucketName,
  firestoreDatabaseId,
  location,
  basePrefix,
  serviceAccountKeyJson,
  setupContext,
  isConfigured,
  maskedBucket,
  maskedProject,
  maskedKeyHint,
  errors,
  disabled,
  onStorageTypeChange,
  onProjectIdChange,
  onBucketNameChange,
  onFirestoreDatabaseIdChange,
  onLocationChange,
  onBasePrefixChange,
  onServiceAccountKeyJsonChange,
}: ConnectionFormProps) {
  const [copiedToken, setCopiedToken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const labelString = setupContext.verificationToken
    ? `adstudiox-verify=${setupContext.verificationToken}`
    : "Generating token...";

  const handleCopyLabel = async () => {
    if (!setupContext.verificationToken) return;
    await navigator.clipboard.writeText(labelString).catch(() => {});
    setCopiedToken(true);
    window.setTimeout(() => setCopiedToken(false), 1800);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => "");
    if (text) {
      onServiceAccountKeyJsonChange(text);
    }
    e.target.value = "";
  };

  return (
    <div className="pt-5 space-y-4">
      {/* Storage Type Toggle */}
      <div>
        <span className="block text-xs font-semibold text-[#141210] mb-1.5">
          GCP Storage Target
        </span>
        <div className="grid grid-cols-2 gap-3 max-w-md">
          {(
            [
              { value: "gcs", label: "Cloud Storage (Bucket)" },
              { value: "firestore", label: "Cloud Firestore (Database)" },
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

      {storageType === "firestore" && (
        <div className="max-w-sm">
          <label
            htmlFor="gcp-firestore-db"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            Firestore Database ID
          </label>
          <input
            id="gcp-firestore-db"
            type="text"
            disabled={disabled}
            value={firestoreDatabaseId}
            onChange={(e) => onFirestoreDatabaseIdChange(e.target.value)}
            placeholder="(default)"
            className="w-full rounded-xl bg-white border border-stone-200 focus:border-[#EA580C] px-3.5 py-2.5 text-sm text-[#141210] outline-none"
          />
          <p className="text-[11px] text-stone-500 mt-1">
            Collections per kind (drafts, sentiment, reports) with deterministic doc IDs.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* GCP Project ID */}
        <div>
          <label
            htmlFor="gcp-project-id"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            GCP Project ID
          </label>
          <input
            id="gcp-project-id"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={projectId}
            onChange={(e) => onProjectIdChange(e.target.value)}
            placeholder={
              isConfigured
                ? `${maskedProject || "proj-****-123"} (in vault)`
                : "e.g. acme-analytics-prod"
            }
            aria-invalid={Boolean(errors.projectId)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-3.5 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.projectId
                ? "border-red-400 focus:border-red-500 focus:bg-white"
                : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />
          {errors.projectId && (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.projectId}
            </p>
          )}
        </div>

        {/* GCS Bucket Name */}
        <div>
          <label
            htmlFor="gcp-bucket-name"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            GCS Bucket Name
          </label>
          <input
            id="gcp-bucket-name"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={bucketName}
            onChange={(e) => onBucketNameChange(e.target.value)}
            placeholder={
              isConfigured
                ? `${maskedBucket || "my-****-bucket"} (in vault)`
                : "e.g. acme-adstudiox-gcs"
            }
            aria-invalid={Boolean(errors.bucketName)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-3.5 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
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

        {/* Location Dropdown */}
        <div>
          <label
            htmlFor="gcp-location-select"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            Bucket Location
          </label>
          <CustomSelect
            id="gcp-location-select"
            disabled={disabled}
            value={location}
            options={GCP_LOCATION_OPTIONS}
            onChange={onLocationChange}
            ariaLabel="Bucket Location"
          />
          {errors.location && (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.location}
            </p>
          )}
        </div>

        {/* Folder Prefix */}
        <div>
          <label
            htmlFor="gcp-base-prefix"
            className="block text-xs font-semibold text-[#141210] mb-1.5"
          >
            Folder Prefix (optional)
          </label>
          <input
            id="gcp-base-prefix"
            type="text"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={basePrefix}
            onChange={(e) => onBasePrefixChange(e.target.value)}
            placeholder="adstudiox/"
            aria-invalid={Boolean(errors.basePrefix)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-3.5 py-2.5 text-sm text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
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

      {/* Required Bucket Ownership Verification Label */}
      <div className="rounded-xl bg-[#FFF9F4] border border-orange-200/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141210]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Bucket Ownership Verification Label</span>
          </span>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Add this exact label to your GCS bucket before running Verify Connection to prove ownership.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-white border border-orange-200 px-3 py-1.5 shrink-0">
          <code className="text-xs font-semibold text-[#EA580C]">
            {labelString}
          </code>
          <button
            type="button"
            disabled={!setupContext.verificationToken}
            onClick={() => void handleCopyLabel()}
            aria-label="Copy bucket verification label"
            className="text-stone-400 hover:text-[#EA580C] cursor-pointer disabled:opacity-40"
          >
            {copiedToken ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Legacy Service Account JSON Key Input */}
      {authMethod === "service_account_key" && (
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="gcp-sa-json"
              className="block text-xs font-semibold text-[#141210]"
            >
              Service Account JSON Key
            </label>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#EA580C] hover:underline cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3 h-3" />
                <span>Upload .json key file</span>
              </button>
            </div>
          </div>

          <textarea
            id="gcp-sa-json"
            rows={4}
            spellCheck={false}
            disabled={disabled}
            value={serviceAccountKeyJson}
            onChange={(e) => onServiceAccountKeyJsonChange(e.target.value)}
            placeholder={
              isConfigured && maskedKeyHint
                ? `Saved key (${maskedKeyHint}) is encrypted in vault. Paste new JSON only to rotate.`
                : '{\n  "type": "service_account",\n  "project_id": "...",\n  "client_email": "...@....iam.gserviceaccount.com",\n  "private_key": "-----BEGIN PRIVATE KEY-----..."\n}'
            }
            aria-invalid={Boolean(errors.serviceAccountKeyJson)}
            className={`w-full rounded-xl bg-[#FFFBF7] border px-4 py-2.5 text-xs text-[#141210] placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.serviceAccountKeyJson
                ? "border-red-400 focus:border-red-500 focus:bg-white"
                : "border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />

          {errors.serviceAccountKeyJson ? (
            <p role="alert" className="text-[11px] font-medium text-red-600 mt-1">
              {errors.serviceAccountKeyJson}
            </p>
          ) : (
            <p className="text-[11px] text-stone-400 mt-1 flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#EA580C]/70 shrink-0" />
              <span>
                Encrypted with AES-256-GCM before storage and never returned to the browser.
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
