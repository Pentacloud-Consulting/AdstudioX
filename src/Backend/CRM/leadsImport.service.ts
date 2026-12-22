import crypto from "crypto";
import type { Db, Filter } from "mongodb";
import { getClientByosDbContext } from "@/Backend/DB/clientByosDb";
import { getDb, isMongoConfigured } from "@/Backend/DB/mongodb";
import { parseCsv, toCsv } from "@/Backend/lib/csv";
import {
  CrmServiceError,
  type CrmFieldDefinition,
  type CrmImportedLeadRecord,
  type CrmImportHistoryRecord,
  type CrmImportSourceKind,
  type CrmProvider,
  type CrmReportImportRecord,
  type CrmReportType,
  type CrmSyncSource,
} from "./crm.types";
import {
  fetchHubSpotReportLeads,
  type RawImportedCrmLead,
} from "./hubspot.service";
import { fetchZohoReportLeads } from "./zoho.service";

const REPORT_IMPORTS_COL = "crm_report_imports";
const LEADS_COL = "crm_leads";
const IMPORT_HISTORY_COL = "crm_import_history";

const indexedDbs = new WeakSet<Db>();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function ensureLeadIndexes(db: Db): Promise<void> {
  if (indexedDbs.has(db)) return;
  await Promise.all([
    db
      .collection(REPORT_IMPORTS_COL)
      .createIndex(
        { workspaceId: 1, provider: 1, reportId: 1 },
        { unique: true }
      ),
    db
      .collection(LEADS_COL)
      .createIndex(
        { workspaceId: 1, provider: 1, reportId: 1, externalLeadId: 1 },
        { unique: true }
      ),
    db
      .collection(LEADS_COL)
      .createIndex({ workspaceId: 1, provider: 1, reportId: 1, updatedAt: -1 }),
    db
      .collection(IMPORT_HISTORY_COL)
      .createIndex({ workspaceId: 1, importedAt: -1 }),
  ]);
  indexedDbs.add(db);
}

async function resolveWorkspaceLeadsDb(workspaceId: string): Promise<Db | null> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (byos?.db) {
    await ensureLeadIndexes(byos.db);
    return byos.db;
  }
  if (!isMongoConfigured()) return null;
  const db = await getDb();
  await ensureLeadIndexes(db);
  return db;
}

async function requireWorkspaceLeadsDb(workspaceId: string): Promise<Db> {
  const db = await resolveWorkspaceLeadsDb(workspaceId);
  if (!db) {
    throw new CrmServiceError(
      503,
      "not_configured",
      "No MongoDB database is configured to store imported CRM leads. Connect Client BYOS Storage or configure MONGODB_URI."
    );
  }
  return db;
}

const PREFERRED_COLUMN_KEYS = [
  "external_lead_id",
  "First_Name",
  "firstname",
  "Last_Name",
  "lastname",
  "Email",
  "email",
  "Phone",
  "phone",
  "Mobile",
  "mobilephone",
  "Company",
  "company",
  "Lead_Status",
  "hs_lead_status",
  "full_name",
  "Full_Name",
  "jobtitle",
  "Designation",
  "Title",
  "lifecyclestage",
  "Lead_Source",
  "hubspot_owner_name",
  "Owner",
  "city",
  "City",
  "state",
  "State",
  "country",
  "Country",
  "createdate",
  "Created_Time",
];

/**
 * Picks clean default display columns (up to 8) preserving natural CRM order
 * and prioritizing Lead ID, First Name, Last Name, Email, Phone, Mobile,
 * Company, and Lead Status.
 */
export function computeDefaultSelectedColumns(
  availableFields: CrmFieldDefinition[],
  maxDefaults = 8
): string[] {
  if (availableFields.length === 0) return [];
  const fieldByKey = new Map(availableFields.map((f) => [f.key, f]));
  const lowerKeyToActual = new Map(
    availableFields.map((f) => [f.key.toLowerCase(), f.key])
  );

  const selected: string[] = [];
  const pushIfPresent = (key: string | undefined) => {
    if (!key || !fieldByKey.has(key) || selected.includes(key)) return;
    selected.push(key);
  };

  for (const preferred of PREFERRED_COLUMN_KEYS) {
    if (selected.length >= maxDefaults) break;
    const exact = fieldByKey.has(preferred)
      ? preferred
      : lowerKeyToActual.get(preferred.toLowerCase());
    pushIfPresent(exact);
  }

  for (const f of availableFields) {
    if (selected.length >= maxDefaults) break;
    if (f.sampleValue && f.sampleValue.trim().length > 0) {
      pushIfPresent(f.key);
    }
  }

  for (const f of availableFields) {
    if (selected.length >= Math.min(maxDefaults, 6)) break;
    pushIfPresent(f.key);
  }

  return selected;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripMongoId<T extends Record<string, unknown>>(doc: T): Omit<T, "_id"> {
  const copy = { ...doc };
  delete (copy as { _id?: unknown })._id;
  return copy;
}

function normalizeEmailCandidate(raw: string | null | undefined): string | null {
  const clean = raw?.trim().toLowerCase() ?? "";
  if (!clean) return null;
  return EMAIL_REGEX.test(clean) ? clean : null;
}

function buildDeterministicLeadId(
  lead: RawImportedCrmLead,
  normalizedEmail: string | null
): string {
  const explicit = lead.externalLeadId?.trim();
  if (explicit && !explicit.startsWith("0.")) {
    return explicit;
  }
  const seed =
    normalizedEmail ||
    [
      lead.fields?.Phone || lead.fields?.phone || "",
      lead.fields?.Mobile || lead.fields?.mobilephone || "",
      lead.displayName || "",
      lead.fields?.Company || lead.fields?.company || "",
    ]
      .filter(Boolean)
      .join("|");
  if (!seed) return "";
  return `gen_${crypto.createHash("sha256").update(seed).digest("hex").slice(0, 16)}`;
}

export interface SanitizedBatchResult {
  leads: RawImportedCrmLead[];
  duplicateCount: number;
  skippedInvalidCount: number;
}

/**
 * Validates incoming lead rows, normalizes emails & IDs, ensures
 * `external_lead_id` is captured in fields, and removes duplicates within
 * the batch without generating non-deterministic IDs.
 */
export function sanitizeAndDeduplicateLeads(
  rawLeads: RawImportedCrmLead[]
): SanitizedBatchResult {
  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const cleanLeads: RawImportedCrmLead[] = [];
  let duplicateCount = 0;
  let skippedInvalidCount = 0;

  for (const row of rawLeads) {
    const cleanFields: Record<string, string> = {};
    for (const [k, v] of Object.entries(row.fields ?? {})) {
      const trimmedVal = String(v ?? "").trim();
      if (trimmedVal.length > 0) {
        cleanFields[k] = trimmedVal;
      }
    }

    const rawEmail =
      row.email ||
      cleanFields.Email ||
      cleanFields.email ||
      cleanFields.email_address ||
      cleanFields.Secondary_Email ||
      "";
    const normalizedEmail = normalizeEmailCandidate(rawEmail);

    const extId = buildDeterministicLeadId(row, normalizedEmail);
    const hasNameOrPhone = Boolean(
      row.displayName ||
        cleanFields.First_Name ||
        cleanFields.firstname ||
        cleanFields.Full_Name ||
        cleanFields.full_name ||
        cleanFields.Phone ||
        cleanFields.phone ||
        cleanFields.Mobile ||
        cleanFields.mobilephone
    );

    if (!extId || (!normalizedEmail && !row.externalLeadId?.trim() && !hasNameOrPhone)) {
      skippedInvalidCount += 1;
      continue;
    }

    if (seenIds.has(extId) || (normalizedEmail && seenEmails.has(normalizedEmail))) {
      duplicateCount += 1;
      continue;
    }

    seenIds.add(extId);
    if (normalizedEmail) {
      seenEmails.add(normalizedEmail);
      if (cleanFields.Email) cleanFields.Email = normalizedEmail;
      if (cleanFields.email) cleanFields.email = normalizedEmail;
    }
    cleanFields.external_lead_id = extId;

    const displayName =
      row.displayName?.trim() ||
      cleanFields.Full_Name ||
      cleanFields.full_name ||
      [
        cleanFields.First_Name || cleanFields.firstname,
        cleanFields.Last_Name || cleanFields.lastname,
      ]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      normalizedEmail ||
      cleanFields.Company ||
      cleanFields.company ||
      `Lead ${extId}`;

    cleanLeads.push({
      externalLeadId: extId,
      email: normalizedEmail,
      displayName,
      fields: cleanFields,
    });
  }

  return { leads: cleanLeads, duplicateCount, skippedInvalidCount };
}

function withExternalLeadIdField(
  provider: CrmSyncSource,
  availableFields: CrmFieldDefinition[],
  sampleId?: string
): CrmFieldDefinition[] {
  const label =
    provider === "zoho"
      ? "Zoho Lead ID"
      : provider === "hubspot"
      ? "HubSpot Contact ID"
      : "Lead ID";
  // Exclude raw `id` / `hs_object_id` from field list since `external_lead_id` represents it cleanly.
  const withoutDuplicateId = availableFields.filter(
    (f) => f.key !== "external_lead_id" && f.key !== "id" && f.key !== "hs_object_id"
  );
  return [
    {
      key: "external_lead_id",
      label,
      type: "string",
      sampleValue: sampleId,
    },
    ...withoutDuplicateId,
  ];
}

async function enrichFieldsWithSamples(
  provider: CrmSyncSource,
  availableFields: CrmFieldDefinition[],
  leads: RawImportedCrmLead[]
): Promise<CrmFieldDefinition[]> {
  const base = withExternalLeadIdField(
    provider,
    availableFields,
    leads[0]?.externalLeadId
  );
  const sampleSlice = leads.slice(0, 15);
  return base.map((field) => {
    if (field.sampleValue && field.sampleValue.trim().length > 0) {
      return field;
    }
    const match = sampleSlice.find((l) => l.fields?.[field.key]?.trim());
    return match ? { ...field, sampleValue: match.fields[field.key] } : field;
  });
}

async function persistSanitizedReportBatch(params: {
  db: Db;
  workspaceId: string;
  provider: CrmSyncSource;
  sourceKind: CrmImportSourceKind;
  reportId: string;
  reportName: string;
  reportType: CrmReportType;
  rawLeads: RawImportedCrmLead[];
  availableFields: CrmFieldDefinition[];
  selectedColumns?: string[];
  replaceRemovedLeads: boolean;
}): Promise<{
  report: CrmReportImportRecord;
  leadsPreview: CrmImportedLeadRecord[];
  historyEntry: CrmImportHistoryRecord;
}> {
  const { leads, duplicateCount, skippedInvalidCount } =
    sanitizeAndDeduplicateLeads(params.rawLeads);

  const enrichedFields = await enrichFieldsWithSamples(
    params.provider,
    params.availableFields,
    leads
  );

  const existingImport = await params.db
    .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
    .findOne({
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: params.reportId,
    });

  const availableKeys = new Set(enrichedFields.map((f) => f.key));
  const requestedColumns = params.selectedColumns
    ?.map((c) => c.trim())
    .filter((c) => Boolean(c) && availableKeys.has(c));
  const preservedColumns = existingImport?.selectedColumns?.filter((col) =>
    availableKeys.has(col)
  );
  const selectedColumns =
    requestedColumns && requestedColumns.length > 0
      ? Array.from(new Set(requestedColumns))
      : preservedColumns && preservedColumns.length > 0
      ? preservedColumns
      : computeDefaultSelectedColumns(enrichedFields);

  const nowIso = new Date().toISOString();
  const leadsCollection = params.db.collection<CrmImportedLeadRecord>(LEADS_COL);

  const existingIdsList =
    leads.length > 0
      ? await leadsCollection
          .find(
            {
              workspaceId: params.workspaceId,
              provider: params.provider,
              reportId: params.reportId,
              externalLeadId: { $in: leads.map((l) => l.externalLeadId) },
            },
            { projection: { externalLeadId: 1, _id: 0 } }
          )
          .toArray()
      : [];
  const existingIdSet = new Set(existingIdsList.map((d) => d.externalLeadId));

  let insertedCount = 0;
  let updatedCount = 0;

  if (leads.length > 0) {
    const ops = leads.map((lead) => {
      if (existingIdSet.has(lead.externalLeadId)) {
        updatedCount += 1;
      } else {
        insertedCount += 1;
      }
      return {
        updateOne: {
          filter: {
            workspaceId: params.workspaceId,
            provider: params.provider,
            reportId: params.reportId,
            externalLeadId: lead.externalLeadId,
          },
          update: {
            $set: {
              sourceKind: params.sourceKind,
              reportName: params.reportName,
              email: lead.email,
              displayName: lead.displayName,
              fields: lead.fields,
              updatedAt: nowIso,
            },
            $setOnInsert: {
              id: crypto.randomUUID(),
              workspaceId: params.workspaceId,
              provider: params.provider,
              reportId: params.reportId,
              externalLeadId: lead.externalLeadId,
              importedAt: nowIso,
            },
          },
          upsert: true,
        },
      };
    });

    for (let i = 0; i < ops.length; i += 500) {
      await leadsCollection.bulkWrite(ops.slice(i, i + 500), { ordered: false });
    }

    if (params.replaceRemovedLeads) {
      await leadsCollection.deleteMany({
        workspaceId: params.workspaceId,
        provider: params.provider,
        reportId: params.reportId,
        externalLeadId: { $nin: leads.map((l) => l.externalLeadId) },
      });
    }
  } else if (params.replaceRemovedLeads) {
    await leadsCollection.deleteMany({
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: params.reportId,
    });
  }

  const totalCount = await leadsCollection.countDocuments({
    workspaceId: params.workspaceId,
    provider: params.provider,
    reportId: params.reportId,
  });

  const reportRecord: CrmReportImportRecord = {
    id: existingImport?.id ?? crypto.randomUUID(),
    workspaceId: params.workspaceId,
    provider: params.provider,
    sourceKind: params.sourceKind,
    reportId: params.reportId,
    reportName: params.reportName,
    reportType: params.reportType,
    importedCount: totalCount,
    availableFields: enrichedFields,
    selectedColumns,
    lastSyncedAt: nowIso,
    updatedAt: nowIso,
  };

  await params.db.collection<CrmReportImportRecord>(REPORT_IMPORTS_COL).updateOne(
    {
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: params.reportId,
    },
    { $set: reportRecord },
    { upsert: true }
  );

  const historyEntry: CrmImportHistoryRecord = {
    id: crypto.randomUUID(),
    workspaceId: params.workspaceId,
    provider: params.provider,
    sourceKind: params.sourceKind,
    reportId: params.reportId,
    reportName: params.reportName,
    reportType: params.reportType,
    totalFetched: params.rawLeads.length,
    insertedCount,
    updatedCount,
    duplicateCount,
    skippedInvalidCount,
    importedAt: nowIso,
  };

  await params.db
    .collection<CrmImportHistoryRecord>(IMPORT_HISTORY_COL)
    .insertOne(historyEntry);

  const previewDocs = await leadsCollection
    .find(
      {
        workspaceId: params.workspaceId,
        provider: params.provider,
        reportId: params.reportId,
      },
      { projection: { _id: 0 } }
    )
    .limit(50)
    .toArray();

  return {
    report: reportRecord,
    leadsPreview: previewDocs,
    historyEntry,
  };
}

/**
 * Fetches available fields and live counts from a CRM report in memory WITHOUT
 * saving anything to MongoDB yet, so the user can customize which fields and
 * order to display before clicking "Save & Sync to ADX".
 */
export async function previewCrmReportBeforeImport(params: {
  workspaceId: string;
  provider: CrmProvider;
  reportId: string;
}): Promise<{
  reportId: string;
  provider: CrmProvider;
  totalCount: number;
  duplicateCount: number;
  skippedInvalidCount: number;
  availableFields: CrmFieldDefinition[];
  suggestedColumns: string[];
}> {
  const cleanReportId = params.reportId.trim();
  if (!cleanReportId) {
    throw new CrmServiceError(400, "invalid_request", "reportId is required.");
  }

  const fetched =
    params.provider === "hubspot"
      ? await fetchHubSpotReportLeads(params.workspaceId, cleanReportId)
      : await fetchZohoReportLeads(params.workspaceId, cleanReportId);

  const { leads, duplicateCount, skippedInvalidCount } =
    sanitizeAndDeduplicateLeads(fetched.leads);

  const availableFields = await enrichFieldsWithSamples(
    params.provider,
    fetched.availableFields,
    leads
  );

  const db = await resolveWorkspaceLeadsDb(params.workspaceId);
  const existingImport = db
    ? await db
        .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
        .findOne({
          workspaceId: params.workspaceId,
          provider: params.provider,
          reportId: cleanReportId,
        })
    : null;

  const availableKeys = new Set(availableFields.map((f) => f.key));
  const preserved = existingImport?.selectedColumns?.filter((c) =>
    availableKeys.has(c)
  );
  const suggestedColumns =
    preserved && preserved.length > 0
      ? preserved
      : computeDefaultSelectedColumns(availableFields);

  return {
    reportId: cleanReportId,
    provider: params.provider,
    totalCount: leads.length,
    duplicateCount,
    skippedInvalidCount,
    availableFields,
    suggestedColumns,
  };
}

export async function importCrmReportToWorkspace(params: {
  workspaceId: string;
  provider: CrmProvider;
  reportId: string;
  reportName?: string;
  reportType?: CrmReportType;
  selectedColumns?: string[];
}): Promise<{
  report: CrmReportImportRecord;
  leadsPreview: CrmImportedLeadRecord[];
  historyEntry: CrmImportHistoryRecord;
}> {
  const cleanReportId = params.reportId.trim();
  if (!cleanReportId) {
    throw new CrmServiceError(400, "invalid_request", "reportId is required.");
  }

  const db = await requireWorkspaceLeadsDb(params.workspaceId);

  const fetched =
    params.provider === "hubspot"
      ? await fetchHubSpotReportLeads(params.workspaceId, cleanReportId)
      : await fetchZohoReportLeads(params.workspaceId, cleanReportId);

  const existingImport = await db
    .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
    .findOne({
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: cleanReportId,
    });

  return persistSanitizedReportBatch({
    db,
    workspaceId: params.workspaceId,
    provider: params.provider,
    sourceKind: "crm_report",
    reportId: cleanReportId,
    reportName:
      params.reportName?.trim() || existingImport?.reportName || cleanReportId,
    reportType:
      params.reportType ?? existingImport?.reportType ?? "crm_report",
    rawLeads: fetched.leads,
    availableFields: fetched.availableFields,
    selectedColumns: params.selectedColumns,
    replaceRemovedLeads: true,
  });
}

/**
 * Imports leads from an uploaded CSV file into the workspace database with full
 * validation, duplicate filtering, and source filename + timestamp traceability.
 */
export async function importCsvLeadsToWorkspace(params: {
  workspaceId: string;
  filename: string;
  csvText: string;
}): Promise<{
  report: CrmReportImportRecord;
  leadsPreview: CrmImportedLeadRecord[];
  historyEntry: CrmImportHistoryRecord;
}> {
  const cleanFilename = params.filename.trim() || "imported-leads.csv";
  const parsed = parseCsv(params.csvText);
  if (parsed.headers.length === 0 || parsed.rows.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "CSV file must include a header row and at least one lead row."
    );
  }

  const db = await requireWorkspaceLeadsDb(params.workspaceId);
  const slug =
    cleanFilename
      .toLowerCase()
      .replace(/\.csv$/i, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "uploaded-file";
  const reportId = `csv:${slug}`;

  const rawLeads: RawImportedCrmLead[] = parsed.rows.map((cells) => {
    const fields: Record<string, string> = {};
    parsed.headers.forEach((header, idx) => {
      const key = header.trim();
      const val = (cells[idx] ?? "").trim();
      if (key && val) {
        fields[key] = val;
      }
    });

    const explicitId =
      fields["Zoho Lead ID"] ||
      fields["Lead ID"] ||
      fields.id ||
      fields.external_lead_id ||
      "";
    const email =
      fields.Email || fields.email || fields["Email Address"] || null;
    const displayName =
      fields["Full Name"] ||
      fields.Full_Name ||
      fields.full_name ||
      [
        fields["First Name"] || fields.First_Name || fields.firstname,
        fields["Last Name"] || fields.Last_Name || fields.lastname,
      ]
        .filter(Boolean)
        .join(" ")
        .trim() ||
      email ||
      null;

    return {
      externalLeadId: explicitId,
      email,
      displayName,
      fields,
    };
  });

  const availableFields: CrmFieldDefinition[] = parsed.headers
    .map((h) => h.trim())
    .filter(Boolean)
    .map((key) => ({
      key,
      label: key,
      type: "string",
      sampleValue: rawLeads.find((l) => l.fields[key])?.fields[key],
    }));

  return persistSanitizedReportBatch({
    db,
    workspaceId: params.workspaceId,
    provider: "csv",
    sourceKind: "csv_file",
    reportId,
    reportName: cleanFilename,
    reportType: "csv_file",
    rawLeads,
    availableFields,
    replaceRemovedLeads: false,
  });
}

export async function listImportedCrmReports(
  workspaceId: string,
  provider?: CrmSyncSource
): Promise<CrmReportImportRecord[]> {
  const db = await resolveWorkspaceLeadsDb(workspaceId);
  if (!db) return [];

  const filter: Filter<CrmReportImportRecord> = provider
    ? { workspaceId, provider }
    : { workspaceId };

  return db
    .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
    .find(filter, { projection: { _id: 0 } })
    .sort({ lastSyncedAt: -1 })
    .toArray();
}

export async function listCrmImportHistory(
  workspaceId: string,
  limit = 25
): Promise<CrmImportHistoryRecord[]> {
  const db = await resolveWorkspaceLeadsDb(workspaceId);
  if (!db) return [];

  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 100);
  return db
    .collection<CrmImportHistoryRecord>(IMPORT_HISTORY_COL)
    .find({ workspaceId }, { projection: { _id: 0 } })
    .sort({ importedAt: -1 })
    .limit(safeLimit)
    .toArray();
}

export async function getImportedCrmReportDetails(params: {
  workspaceId: string;
  provider?: CrmSyncSource;
  reportId: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  report: CrmReportImportRecord;
  leads: CrmImportedLeadRecord[];
  total: number;
  page: number;
  pageSize: number;
} | null> {
  const db = await resolveWorkspaceLeadsDb(params.workspaceId);
  if (!db) return null;

  const cleanReportId = params.reportId.trim();
  const isAllReports = cleanReportId === "ALL";
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(Math.max(1, Math.floor(params.pageSize ?? 50)), 200);
  const skip = (page - 1) * pageSize;

  let report: CrmReportImportRecord | null = null;
  let baseFilter: Filter<CrmImportedLeadRecord>;

  if (isAllReports) {
    const allReports = await listImportedCrmReports(
      params.workspaceId,
      params.provider
    );
    if (allReports.length === 0) return null;

    const mergedFieldMap = new Map<string, CrmFieldDefinition>();
    let totalImported = 0;
    for (const rep of allReports) {
      totalImported += rep.importedCount;
      for (const f of rep.availableFields) {
        if (!mergedFieldMap.has(f.key)) {
          mergedFieldMap.set(f.key, f);
        }
      }
    }
    const availableFields = Array.from(mergedFieldMap.values());
    report = {
      id: "all",
      workspaceId: params.workspaceId,
      provider: params.provider ?? allReports[0].provider,
      sourceKind: "crm_report",
      reportId: "ALL",
      reportName: "All Stored Leads",
      reportType: "all",
      importedCount: totalImported,
      availableFields,
      selectedColumns: computeDefaultSelectedColumns(availableFields),
      lastSyncedAt: allReports[0].lastSyncedAt,
      updatedAt: allReports[0].updatedAt,
    };
    baseFilter = params.provider
      ? { workspaceId: params.workspaceId, provider: params.provider }
      : { workspaceId: params.workspaceId };
  } else {
    if (!params.provider) return null;
    report = await db
      .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
      .findOne(
        {
          workspaceId: params.workspaceId,
          provider: params.provider,
          reportId: cleanReportId,
        },
        { projection: { _id: 0 } }
      );
    if (!report) return null;
    baseFilter = {
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: cleanReportId,
    };
  }

  const trimmedSearch = params.search?.trim();
  let filter: Filter<CrmImportedLeadRecord> = baseFilter;
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), "i");
    const searchableFieldKeys = Array.from(
      new Set([
        ...report.selectedColumns,
        ...report.availableFields.slice(0, 25).map((f) => f.key),
      ])
    ).slice(0, 30);

    const orClauses: Array<Record<string, unknown>> = [
      { email: regex },
      { displayName: regex },
      { externalLeadId: regex },
      { reportName: regex },
      ...searchableFieldKeys.map((key) => ({ [`fields.${key}`]: regex })),
    ];
    filter = {
      ...baseFilter,
      $or: orClauses,
    } as Filter<CrmImportedLeadRecord>;
  }

  const leadsCol = db.collection<CrmImportedLeadRecord>(LEADS_COL);
  const [total, rawLeads] = await Promise.all([
    leadsCol.countDocuments(filter),
    leadsCol
      .find(filter, { projection: { _id: 0 } })
      .sort({ updatedAt: -1, importedAt: 1 })
      .skip(skip)
      .limit(pageSize)
      .toArray(),
  ]);

  return {
    report: stripMongoId(
      report as unknown as Record<string, unknown>
    ) as unknown as CrmReportImportRecord,
    leads: rawLeads,
    total,
    page,
    pageSize,
  };
}

export async function updateImportedReportColumns(params: {
  workspaceId: string;
  provider: CrmSyncSource;
  reportId: string;
  selectedColumns: string[];
}): Promise<CrmReportImportRecord> {
  const db = await requireWorkspaceLeadsDb(params.workspaceId);
  const report = await db
    .collection<CrmReportImportRecord>(REPORT_IMPORTS_COL)
    .findOne(
      {
        workspaceId: params.workspaceId,
        provider: params.provider,
        reportId: params.reportId.trim(),
      },
      { projection: { _id: 0 } }
    );

  if (!report) {
    throw new CrmServiceError(
      404,
      "invalid_request",
      "Imported report was not found in this workspace."
    );
  }

  const availableKeys = new Set(report.availableFields.map((f) => f.key));
  const normalizedColumns: string[] = [];
  for (const col of params.selectedColumns) {
    const clean = col.trim();
    if (!clean) continue;
    if (availableKeys.size > 0 && !availableKeys.has(clean)) continue;
    if (!normalizedColumns.includes(clean)) {
      normalizedColumns.push(clean);
    }
  }

  if (normalizedColumns.length === 0) {
    throw new CrmServiceError(
      400,
      "invalid_request",
      "Select at least one CRM field to display."
    );
  }

  const nowIso = new Date().toISOString();
  await db.collection<CrmReportImportRecord>(REPORT_IMPORTS_COL).updateOne(
    {
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: params.reportId.trim(),
    },
    {
      $set: {
        selectedColumns: normalizedColumns,
        updatedAt: nowIso,
      },
    }
  );

  return {
    ...report,
    selectedColumns: normalizedColumns,
    updatedAt: nowIso,
  };
}

export async function exportImportedReportCsv(params: {
  workspaceId: string;
  provider?: CrmSyncSource;
  reportId: string;
}): Promise<{ filename: string; csv: string }> {
  const details = await getImportedCrmReportDetails({
    workspaceId: params.workspaceId,
    provider: params.provider,
    reportId: params.reportId,
    page: 1,
    pageSize: 5000,
  });

  if (!details) {
    throw new CrmServiceError(
      404,
      "invalid_request",
      "Imported report was not found."
    );
  }

  const { report, leads } = details;
  const fieldLabelMap = new Map(
    report.availableFields.map((f) => [f.key, f.label || f.key])
  );
  const columns =
    report.selectedColumns.length > 0
      ? report.selectedColumns
      : computeDefaultSelectedColumns(report.availableFields);

  const headers = [
    ...columns.map((key) => fieldLabelMap.get(key) || key),
    "Source Report / File",
    "Imported Date & Time",
  ];
  const rows = leads.map((lead) => [
    ...columns.map((key) => lead.fields?.[key] ?? ""),
    lead.reportName,
    lead.importedAt,
  ]);

  const safeSlug = report.reportName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  return {
    filename: `${params.provider ?? "all"}-${safeSlug || "crm-leads"}.csv`,
    csv: `\uFEFF${toCsv(headers, rows)}`,
  };
}

export async function deleteImportedCrmReport(params: {
  workspaceId: string;
  provider: CrmSyncSource;
  reportId: string;
}): Promise<boolean> {
  const db = await resolveWorkspaceLeadsDb(params.workspaceId);
  if (!db) return false;
  const cleanReportId = params.reportId.trim();
  const [reportRes] = await Promise.all([
    db.collection(REPORT_IMPORTS_COL).deleteOne({
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: cleanReportId,
    }),
    db.collection(LEADS_COL).deleteMany({
      workspaceId: params.workspaceId,
      provider: params.provider,
      reportId: cleanReportId,
    }),
  ]);
  return reportRes.deletedCount > 0;
}

export async function deleteAllImportedCrmDataForProvider(
  workspaceId: string,
  provider: CrmSyncSource
): Promise<void> {
  const targets: Db[] = [];
  const byos = await getClientByosDbContext({ workspaceId });
  if (byos?.db) targets.push(byos.db);
  if (isMongoConfigured()) {
    const fallbackDb = await getDb();
    if (!targets.some((d) => d.databaseName === fallbackDb.databaseName)) {
      targets.push(fallbackDb);
    }
  }

  for (const db of targets) {
    await Promise.all([
      db.collection(REPORT_IMPORTS_COL).deleteMany({ workspaceId, provider }),
      db.collection(LEADS_COL).deleteMany({ workspaceId, provider }),
      db.collection(IMPORT_HISTORY_COL).deleteMany({ workspaceId, provider }),
    ]);
  }
}

/**
 * Optional Zapier helper: stores structured webhook lead rows in the workspace DB.
 */
export async function upsertZapierReportLeads(params: {
  workspaceId: string;
  reportName: string;
  rows: Array<{
    externalLeadId?: string;
    email?: string;
    displayName?: string;
    fields: Record<string, string>;
  }>;
}): Promise<number> {
  if (params.rows.length === 0) return 0;
  const db = await resolveWorkspaceLeadsDb(params.workspaceId);
  if (!db) return 0;

  const reportName = params.reportName.trim() || "Zapier CRM Webhook";
  const reportId = `zapier:${
    reportName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "default"
  }`;

  const rawLeads: RawImportedCrmLead[] = params.rows.map((row) => ({
    externalLeadId: row.externalLeadId?.trim() || "",
    email: row.email ?? row.fields.email ?? row.fields.Email ?? null,
    displayName:
      row.displayName ??
      row.fields.full_name ??
      row.fields.Full_Name ??
      row.fields.name ??
      null,
    fields: row.fields,
  }));

  const availableFields: CrmFieldDefinition[] = [];
  const seenKeys = new Set<string>();
  for (const row of rawLeads) {
    for (const [key, val] of Object.entries(row.fields)) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        availableFields.push({ key, label: key, sampleValue: val });
      }
    }
  }

  const res = await persistSanitizedReportBatch({
    db,
    workspaceId: params.workspaceId,
    provider: "zapier",
    sourceKind: "zapier",
    reportId,
    reportName,
    reportType: "zapier",
    rawLeads,
    availableFields,
    replaceRemovedLeads: false,
  });

  return res.historyEntry.insertedCount + res.historyEntry.updatedCount;
}
