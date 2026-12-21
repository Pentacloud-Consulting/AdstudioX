"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { parseCsv, toCsv } from "@/Backend/lib/csv";

export interface BuilderAdAccount {
  accountId: string;
  name: string;
  status: string;
  currency: string;
}

interface Props {
  account: BuilderAdAccount;
  onClose: () => void;
}

type BuilderType = "contact_list" | "company_list";
type WizardStep = 1 | 2 | 3;

interface ParsedContactState {
  type: "contact_list";
  items: string[];
  rowsRead: number;
  valid: number;
  invalid: number;
  duplicatesRemoved: number;
  overCap: boolean;
}

interface ParsedCompanyItem {
  companyName?: string;
  companyWebsiteDomain?: string;
  companyEmailDomain?: string;
  companyPageUrl?: string;
  organizationUrn?: string;
}

interface ParsedCompanyState {
  type: "company_list";
  items: ParsedCompanyItem[];
  rowsRead: number;
  valid: number;
  invalid: number;
  duplicatesRemoved: number;
  overCap: boolean;
}

type ParsedListState = ParsedContactState | ParsedCompanyState;

interface ExistingAudienceItem {
  id: string;
  name: string;
  type: string | null;
  status: string;
  approximateSize: number | null;
  createdAt: string | null;
}

interface BuilderFinalResult {
  segmentId: string;
  audienceName: string;
  audienceType: BuilderType;
  received: number;
  valid: number;
  skippedInvalid: number;
  succeeded: number;
  failed: number;
  chunksAttempted: number;
  chunksFailed: number;
  cancelled: boolean;
  date: string;
}

const MAX_CSV_BYTES = 5 * 1024 * 1024;
const CLIENT_CHUNK_SIZE = 1000;
const CLIENT_TOTAL_CAP = 5000;
const COMPANY_POST_CREATE_DELAY_MS = 5000;
const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapBuilderError(code?: string, apiError?: string): string {
  switch (code) {
    case "no_connection":
      return "LinkedIn is not connected";
    case "missing_scope":
      return "Missing audience permission. Disconnect and reconnect LinkedIn";
    case "ad_account_not_found":
      return "Ad account not found. Reconnect LinkedIn and make sure the account ID is registered in the app's Advertising API settings";
    case "segment_not_found":
      return "Audience segment not found for this ad account.";
    case "unsupported_type":
      return "This audience type is not supported yet.";
    case "rate_limited":
      return "Too many requests. Try again in a few minutes";
    case "linkedin_rejected":
      return apiError || "LinkedIn rejected the audience request.";
    default:
      return apiError || "Failed to process LinkedIn audience request.";
  }
}

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function sleepMs(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export default function LinkedInAudienceBuilder({
  account,
  onClose,
}: Props) {
  const [companyConfirmed, setCompanyConfirmed] = useState(false);
  const [step, setStep] = useState<WizardStep>(1);
  const [audienceType, setAudienceType] = useState<BuilderType>("contact_list");
  const [audienceName, setAudienceName] = useState("AdStudioX Audience");
  const [parsedList, setParsedList] = useState<ParsedListState | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [finalResult, setFinalResult] = useState<BuilderFinalResult | null>(
    null
  );

  const [existingAudiences, setExistingAudiences] = useState<
    ExistingAudienceItem[]
  >([]);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [existingError, setExistingError] = useState<string | null>(null);

  const cancelRef = useRef(false);

  const clearSensitiveState = () => {
    setParsedList(null);
    setParseError(null);
  };

  const handleClose = () => {
    cancelRef.current = true;
    clearSensitiveState();
    onClose();
  };

  const loadExistingAudiences = async () => {
    setLoadingExisting(true);
    setExistingError(null);
    try {
      const res = await fetch(
        `/api/integrations/linkedin/audiences/list?adAccountId=${encodeURIComponent(
          account.accountId
        )}`
      );
      const data = (await res.json()) as {
        ok?: boolean;
        audiences?: ExistingAudienceItem[];
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setExistingError(mapBuilderError(data.code, data.error));
        return;
      }
      setExistingAudiences(Array.isArray(data.audiences) ? data.audiences : []);
    } catch {
      setExistingError("Network error while loading existing audiences.");
    } finally {
      setLoadingExisting(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch(
      `/api/integrations/linkedin/audiences/list?adAccountId=${encodeURIComponent(
        account.accountId
      )}`
    )
      .then(async (res) => {
        const data = (await res.json()) as {
          ok?: boolean;
          audiences?: ExistingAudienceItem[];
          code?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.ok) {
          setExistingError(mapBuilderError(data.code, data.error));
          return;
        }
        setExistingError(null);
        setExistingAudiences(Array.isArray(data.audiences) ? data.audiences : []);
      })
      .catch(() => {
        if (active) {
          setExistingError("Network error while loading existing audiences.");
        }
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [account.accountId]);

  const handleDownloadTemplate = () => {
    if (audienceType === "contact_list") {
      triggerCsvDownload(
        "linkedin-contact-list-template.csv",
        toCsv(["email"], [])
      );
    } else {
      triggerCsvDownload(
        "linkedin-company-list-template.csv",
        toCsv(
          [
            "companyName",
            "companyWebsiteDomain",
            "companyEmailDomain",
            "companyPageUrl",
          ],
          []
        )
      );
    }
  };

  const handleCsvUpload = async (file: File | undefined) => {
    setParseError(null);
    setParsedList(null);
    setFinalResult(null);
    setSubmitError(null);

    if (!file) return;
    if (file.size > MAX_CSV_BYTES) {
      setParseError("CSV file is too large (maximum 5 MB).");
      return;
    }

    const text = await file.text();
    const { headers, rows } = parseCsv(text);
    if (headers.length === 0) {
      setParseError("The selected CSV file is empty.");
      return;
    }

    if (audienceType === "contact_list") {
      const normalizedHeaders = headers.map((h) => h.toLowerCase());
      const emailHeaderIdx = normalizedHeaders.findIndex((h) =>
        ["email", "e-mail", "email address"].includes(h)
      );

      let candidateRows: string[];
      if (emailHeaderIdx >= 0) {
        candidateRows = rows.map((r) => r[emailHeaderIdx] ?? "");
      } else if (headers.length === 1) {
        candidateRows = [headers[0], ...rows.map((r) => r[0] ?? "")];
      } else {
        setParseError(
          "Could not find an email column (expected header: email, e-mail, or email address)."
        );
        return;
      }

      const unique = new Set<string>();
      let validCount = 0;
      let invalidCount = 0;
      let duplicatesRemoved = 0;

      for (const rawCell of candidateRows) {
        const normalized = rawCell.trim().toLowerCase();
        if (!normalized || !BASIC_EMAIL_REGEX.test(normalized)) {
          invalidCount += 1;
          continue;
        }
        validCount += 1;
        if (unique.has(normalized)) {
          duplicatesRemoved += 1;
        } else {
          unique.add(normalized);
        }
      }

      const deduped = Array.from(unique);
      setParsedList({
        type: "contact_list",
        items: deduped.slice(0, CLIENT_TOTAL_CAP),
        rowsRead: candidateRows.length,
        valid: validCount,
        invalid: invalidCount,
        duplicatesRemoved,
        overCap: deduped.length > CLIENT_TOTAL_CAP,
      });
      return;
    }

    // Company list (ABM)
    const headerMap = new Map<string, number>();
    headers.forEach((h, idx) => {
      const key = h.toLowerCase().replace(/[\s_-]+/g, "");
      headerMap.set(key, idx);
    });

    const nameIdx = headerMap.get("companyname") ?? -1;
    const webIdx = headerMap.get("companywebsitedomain") ?? -1;
    const emailDomIdx = headerMap.get("companyemaildomain") ?? -1;
    const pageIdx = headerMap.get("companypageurl") ?? -1;
    const orgIdx = headerMap.get("organizationurn") ?? -1;

    const hasCompanyHeaders =
      nameIdx >= 0 || webIdx >= 0 || emailDomIdx >= 0 || pageIdx >= 0 || orgIdx >= 0;

    let candidateObjects: ParsedCompanyItem[];
    if (hasCompanyHeaders) {
      candidateObjects = rows.map((r) => ({
        ...(nameIdx >= 0 && r[nameIdx] ? { companyName: r[nameIdx] } : {}),
        ...(webIdx >= 0 && r[webIdx] ? { companyWebsiteDomain: r[webIdx] } : {}),
        ...(emailDomIdx >= 0 && r[emailDomIdx]
          ? { companyEmailDomain: r[emailDomIdx] }
          : {}),
        ...(pageIdx >= 0 && r[pageIdx] ? { companyPageUrl: r[pageIdx] } : {}),
        ...(orgIdx >= 0 && r[orgIdx] ? { organizationUrn: r[orgIdx] } : {}),
      }));
    } else if (headers.length === 1) {
      const allSingle = [headers[0], ...rows.map((r) => r[0] ?? "")];
      candidateObjects = allSingle.map((val) =>
        val.includes(".") && !val.includes(" ")
          ? { companyWebsiteDomain: val }
          : { companyName: val }
      );
    } else {
      setParseError(
        "Could not find company columns (expected companyName, companyWebsiteDomain, companyEmailDomain, companyPageUrl, or organizationUrn)."
      );
      return;
    }

    const deduped = new Map<string, ParsedCompanyItem>();
    let validCount = 0;
    let invalidCount = 0;
    let duplicatesRemoved = 0;

    for (const item of candidateObjects) {
      const hasAny = Boolean(
        item.companyName ||
          item.companyWebsiteDomain ||
          item.companyEmailDomain ||
          item.companyPageUrl ||
          item.organizationUrn
      );
      if (!hasAny) {
        invalidCount += 1;
        continue;
      }
      validCount += 1;
      const key = JSON.stringify(item).toLowerCase();
      if (deduped.has(key)) {
        duplicatesRemoved += 1;
      } else {
        deduped.set(key, item);
      }
    }

    const list = Array.from(deduped.values());
    setParsedList({
      type: "company_list",
      items: list.slice(0, CLIENT_TOTAL_CAP),
      rowsRead: candidateObjects.length,
      valid: validCount,
      invalid: invalidCount,
      duplicatesRemoved,
      overCap: list.length > CLIENT_TOTAL_CAP,
    });
  };

  const runChunkedUpload = async () => {
    if (!parsedList || parsedList.items.length === 0) return;
    const trimmedName = audienceName.trim();
    if (!trimmedName) {
      setSubmitError("Audience name is required.");
      return;
    }

    cancelRef.current = false;
    setSubmitting(true);
    setSubmitError(null);
    setFinalResult(null);
    setProgressPct(5);
    setProgressText("Creating audience segment...");

    try {
      const createRes = await fetch(
        "/api/integrations/linkedin/audiences/create",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            adAccountId: account.accountId,
            audienceName: trimmedName,
            audienceType: parsedList.type,
          }),
        }
      );

      const createData = (await createRes.json()) as {
        ok?: boolean;
        segmentId?: string;
        code?: string;
        error?: string;
      };

      if (!createRes.ok || !createData.ok || !createData.segmentId) {
        setSubmitError(mapBuilderError(createData.code, createData.error));
        setSubmitting(false);
        return;
      }

      const segmentId = createData.segmentId;
      const items = parsedList.items;
      const totalChunks = Math.ceil(items.length / CLIENT_CHUNK_SIZE);

      // LinkedIn needs a few seconds before a new audience accepts members
      // (emails or companies); uploading at once can return 404.
      if (!cancelRef.current) {
        setProgressText(
          "Audience created. Waiting 5s for LinkedIn to set it up..."
        );
        await sleepMs(COMPANY_POST_CREATE_DELAY_MS);
      }

      let totalReceived = 0;
      let totalValid = 0;
      let totalSkipped = 0;
      let totalSucceeded = 0;
      let totalFailed = 0;
      let chunksAttempted = 0;
      let chunksFailed = 0;

      for (let i = 0; i < totalChunks; i += 1) {
        if (cancelRef.current) break;

        chunksAttempted += 1;
        setProgressText(`Uploading chunk ${i + 1} of ${totalChunks}...`);
        const chunk = items.slice(
          i * CLIENT_CHUNK_SIZE,
          (i + 1) * CLIENT_CHUNK_SIZE
        );

        const endpoint =
          parsedList.type === "contact_list"
            ? "/api/integrations/linkedin/audiences/add-users"
            : "/api/integrations/linkedin/audiences/add-companies";

        const bodyPayload =
          parsedList.type === "contact_list"
            ? { adAccountId: account.accountId, segmentId, emails: chunk }
            : { adAccountId: account.accountId, segmentId, companies: chunk };

        let chunkOk = false;
        let lastCode: string | undefined;
        let lastErr: string | undefined;

        for (let attempt = 0; attempt <= 2; attempt += 1) {
          if (cancelRef.current) break;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(bodyPayload),
          });
          const resData = (await res.json()) as {
            ok?: boolean;
            received?: number;
            valid?: number;
            skippedInvalid?: number;
            succeeded?: number;
            failed?: number;
            code?: string;
            error?: string;
          };

          if (res.ok && resData.ok) {
            totalReceived += Number(resData.received ?? 0);
            totalValid += Number(resData.valid ?? 0);
            totalSkipped += Number(resData.skippedInvalid ?? 0);
            totalSucceeded += Number(resData.succeeded ?? 0);
            totalFailed += Number(resData.failed ?? 0);
            chunkOk = true;
            break;
          }

          lastCode = resData.code;
          lastErr = resData.error;
          const isTransient = res.status === 429 || res.status >= 500;
          if (!isTransient || attempt === 2) break;
          await sleepMs(600 * 2 ** attempt);
        }

        if (!chunkOk && !cancelRef.current) {
          chunksFailed += 1;
          totalReceived += chunk.length;
          // These rows already passed the file check; LinkedIn refused the upload.
          totalValid += chunk.length;
          totalFailed += chunk.length;
          setSubmitError(mapBuilderError(lastCode, lastErr));
        }

        setProgressPct(Math.round(((i + 1) / totalChunks) * 100));
      }

      setFinalResult({
        segmentId,
        audienceName: trimmedName,
        audienceType: parsedList.type,
        received: totalReceived,
        valid: totalValid,
        skippedInvalid: totalSkipped,
        succeeded: totalSucceeded,
        failed: totalFailed,
        chunksAttempted,
        chunksFailed,
        cancelled: cancelRef.current,
        date: new Date().toISOString(),
      });

      clearSensitiveState();
      void loadExistingAudiences();
    } catch {
      setSubmitError("Network error during Audience Builder upload.");
    } finally {
      setSubmitting(false);
      setProgressText(null);
    }
  };

  if (!companyConfirmed) {
    return (
      <div className="rounded-2xl bg-[#FFFBF7] border border-orange-300 p-5 space-y-3">
        <p className="text-xs font-semibold text-[#141210]">
          Are you sure you want to create a Matched Audience in {account.name}?
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompanyConfirmed(true)}
            className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-1.5 rounded-lg bg-white border border-orange-200 text-xs font-semibold text-stone-600 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200 p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-100">
        <div>
          <h3 className="text-sm font-semibold text-[#141210]">
            Audience Builder · Step {step} of 3
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Account: <strong className="text-[#141210]">{account.name}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="text-xs font-semibold text-stone-500 hover:text-[#EA580C] cursor-pointer self-start sm:self-auto"
        >
          Close
        </button>
      </div>

      {/* STEP 1: Choose Audience Type */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => {
                setAudienceType("contact_list");
                clearSensitiveState();
              }}
              className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                audienceType === "contact_list"
                  ? "bg-white border-[#EA580C] ring-1 ring-[#EA580C]"
                  : "bg-white border-orange-100 hover:border-orange-300"
              }`}
            >
              <div className="font-semibold text-[#141210]">
                Contact list (emails)
              </div>
              <p className="text-stone-500 mt-1">
                Upload a CSV of contact emails. Hashed with SHA-256 in memory.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setAudienceType("company_list");
                clearSensitiveState();
              }}
              className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                audienceType === "company_list"
                  ? "bg-white border-[#EA580C] ring-1 ring-[#EA580C]"
                  : "bg-white border-orange-100 hover:border-orange-300"
              }`}
            >
              <div className="font-semibold text-[#141210]">
                Company list (ABM)
              </div>
              <p className="text-stone-500 mt-1">
                Upload target companies by name, website domain, email domain, or LinkedIn URL.
              </p>
            </button>

            <div className="rounded-xl p-4 border border-stone-200 bg-stone-50 opacity-75">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-stone-700">Retargeting</span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-semibold text-stone-500">
                  Coming soon
                </span>
              </div>
              <p className="text-stone-500 mt-1">
                Website, video, and lead-gen retargeting requires Insight Tag / Ad Page Sets setup.
              </p>
            </div>

            <div className="rounded-xl p-4 border border-orange-100 bg-white">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#141210]">
                  Predictive audience
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF9F4] border border-orange-200 text-[10px] font-semibold text-[#EA580C]">
                  Guide
                </span>
              </div>
              <p className="text-stone-500 mt-1">
                AdStudioX does not create predictive audiences yet. Requires a seed list of at least 300 members, cannot be shared across ad accounts, and takes up to 4 days in Campaign Manager:
              </p>
              <ol className="list-decimal list-inside text-stone-600 mt-1.5 space-y-0.5">
                <li>Create the seed contact list here (300+ rows).</li>
                <li>Wait until Campaign Manager shows the seed ready.</li>
                <li>Create the Predictive audience in Campaign Manager.</li>
              </ol>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-xs font-semibold cursor-pointer"
            >
              Continue to Import
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Import Data */}
      {step === 2 && (
        <div className="space-y-4 text-xs">
          <div>
            <label
              htmlFor="builder-audience-name"
              className="block font-semibold text-[#141210] mb-1"
            >
              Audience name
            </label>
            <input
              id="builder-audience-name"
              type="text"
              value={audienceName}
              onChange={(e) => setAudienceName(e.target.value)}
              className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 text-xs text-[#141210] focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer">
              Upload CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  void handleCsvUpload(f);
                  e.target.value = "";
                }}
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3.5 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-[#EA580C] hover:bg-orange-50 cursor-pointer"
            >
              Download CSV template
            </button>

            <button
              type="button"
              disabled
              className="px-3.5 py-2 rounded-xl bg-stone-100 border border-stone-200 font-semibold text-stone-400 cursor-not-allowed"
            >
              Import from CRM (Coming soon)
            </button>
          </div>

          {audienceType === "contact_list" && (
            <p className="text-[11px] text-stone-500">
              Note: Predictive audiences require at least 300 members, and LinkedIn may match fewer members than uploaded. Zero retention: emails are hashed in memory and never stored.
            </p>
          )}

          {parseError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700">
              {parseError}
            </div>
          )}

          {parsedList && (
            <div className="rounded-xl bg-white border border-orange-100 p-3.5 space-y-1">
              <p className="font-semibold text-[#141210]">
                CSV parsed (counts only — raw data is not displayed or stored):
              </p>
              <p className="text-stone-600">
                Rows read: <strong>{parsedList.rowsRead}</strong> · Valid:{" "}
                <strong>{parsedList.valid}</strong> · Invalid:{" "}
                <strong>{parsedList.invalid}</strong> · Duplicates removed:{" "}
                <strong>{parsedList.duplicatesRemoved}</strong> · Ready to upload:{" "}
                <strong>{parsedList.items.length}</strong>
              </p>
              {parsedList.overCap && (
                <p className="text-amber-700 font-medium">
                  Over-cap warning: File exceeded {CLIENT_TOTAL_CAP} unique rows; trimmed to {CLIENT_TOTAL_CAP}.
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-3.5 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-stone-600 cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={!parsedList || parsedList.items.length === 0 || !audienceName.trim()}
              onClick={() => setStep(3)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              Review &amp; Create
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Review & Create */}
      {step === 3 && (
        <div className="space-y-4 text-xs">
          {!finalResult && parsedList && (
            <div className="rounded-xl bg-white border border-orange-100 p-4 space-y-1.5">
              <p>
                <strong>Account:</strong> {account.name}
              </p>
              <p>
                <strong>Type:</strong>{" "}
                {parsedList.type === "contact_list"
                  ? "Contact list (emails)"
                  : "Company list (ABM)"}
              </p>
              <p>
                <strong>Audience name:</strong> {audienceName}
              </p>
              <p>
                <strong>Ready to upload:</strong> {parsedList.items.length} unique rows (chunks of {CLIENT_CHUNK_SIZE})
              </p>
            </div>
          )}

          {submitting && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-stone-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
                <span>{progressText || "Uploading..."}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-orange-100 overflow-hidden">
                <div
                  className="h-full bg-[#EA580C] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {submitError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700">
              {submitError}
            </div>
          )}

          {finalResult && (
            <div
              className={`rounded-xl border px-4 py-3 space-y-2 ${
                finalResult.chunksFailed > 0 || finalResult.cancelled
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <p className="font-semibold">
                {finalResult.cancelled
                  ? "Upload cancelled"
                  : finalResult.chunksFailed > 0
                  ? `Completed with ${finalResult.chunksFailed} failed chunk(s)`
                  : "Audience created and synced"}
              </p>
              <p>
                Audience ID: <strong>{finalResult.segmentId}</strong>
              </p>
              <p>
                Received: <strong>{finalResult.received}</strong> · Valid:{" "}
                <strong>{finalResult.valid}</strong> · Skipped:{" "}
                <strong>{finalResult.skippedInvalid}</strong> · Succeeded:{" "}
                <strong>{finalResult.succeeded}</strong> · Failed:{" "}
                <strong>{finalResult.failed}</strong>
              </p>
              {finalResult.succeeded === 0 && (
                <p className="text-[11px] font-medium">
                  Note: An empty audience ({finalResult.audienceName}, ID:{" "}
                  {finalResult.segmentId}) was created in LinkedIn Campaign Manager and can be deleted there.
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  const csv = toCsv(
                    [
                      "audienceName",
                      "segmentId",
                      "audienceType",
                      "adAccountName",
                      "received",
                      "valid",
                      "skippedInvalid",
                      "succeeded",
                      "failed",
                      "date",
                    ],
                    [
                      [
                        finalResult.audienceName,
                        finalResult.segmentId,
                        finalResult.audienceType,
                        account.name,
                        finalResult.received,
                        finalResult.valid,
                        finalResult.skippedInvalid,
                        finalResult.succeeded,
                        finalResult.failed,
                        finalResult.date,
                      ],
                    ]
                  );
                  triggerCsvDownload("linkedin-audience-summary.csv", csv);
                }}
                className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 text-[#EA580C] font-semibold cursor-pointer"
              >
                Export summary
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {!finalResult && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep(2)}
                  className="px-3.5 py-2 rounded-xl bg-white border border-orange-200 font-semibold text-stone-600 cursor-pointer disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting || !parsedList || parsedList.items.length === 0}
                  onClick={() => void runChunkedUpload()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Creating..." : "Create audience"}
                </button>
              </>
            )}
            {submitting && (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="px-3.5 py-2 rounded-xl bg-white border border-red-200 font-semibold text-red-700 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {/* Existing Audiences Table */}
      <div className="pt-4 border-t border-orange-100 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold text-[#141210]">
            Existing audiences ({existingAudiences.length})
          </h4>
          {existingAudiences.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const csv = toCsv(
                  ["id", "name", "type", "status", "approximateSize", "createdAt"],
                  existingAudiences.map((a) => [
                    a.id,
                    a.name,
                    a.type,
                    a.status,
                    a.approximateSize,
                    a.createdAt,
                  ])
                );
                triggerCsvDownload("linkedin-existing-audiences.csv", csv);
              }}
              className="px-3 py-1 rounded-lg bg-white border border-orange-200 font-semibold text-[#EA580C] cursor-pointer"
            >
              Download audiences list (CSV)
            </button>
          )}
        </div>

        {loadingExisting && (
          <p className="text-stone-500">Loading existing audiences...</p>
        )}
        {existingError && (
          <p className="text-red-700">{existingError}</p>
        )}
        {!loadingExisting && !existingError && existingAudiences.length === 0 && (
          <p className="text-stone-500">No existing audiences found for this account.</p>
        )}
        {existingAudiences.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-orange-100 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF9F4] text-stone-500 border-b border-orange-100">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Approx. Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-50 text-[#141210]">
                {existingAudiences.map((aud) => (
                  <tr key={aud.id}>
                    <td className="px-3 py-2 font-medium">{aud.name}</td>
                    <td className="px-3 py-2">{aud.type ?? "—"}</td>
                    <td className="px-3 py-2">{aud.status}</td>
                    <td className="px-3 py-2">
                      {aud.approximateSize !== null
                        ? aud.approximateSize.toLocaleString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
