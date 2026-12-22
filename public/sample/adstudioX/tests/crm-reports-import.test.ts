import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CrmFieldDefinition } from "@/Backend/CRM/crm.types";

type Doc = Record<string, unknown>;

function matchesFilter(doc: Doc, filter: Doc): boolean {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(expected)) {
      const hit = expected.some((sub) => matchesFilter(doc, sub as Doc));
      if (!hit) return false;
      continue;
    }

    const parts = key.split(".");
    let cur: unknown = doc;
    for (const part of parts) {
      if (cur && typeof cur === "object") {
        cur = (cur as Record<string, unknown>)[part];
      } else {
        cur = undefined;
      }
    }

    if (expected instanceof RegExp) {
      if (typeof cur !== "string" || !expected.test(cur)) return false;
    } else if (
      expected &&
      typeof expected === "object" &&
      "$in" in (expected as Doc)
    ) {
      const list = (expected as { $in: unknown[] }).$in;
      if (!list.includes(cur)) return false;
    } else if (
      expected &&
      typeof expected === "object" &&
      "$nin" in (expected as Doc)
    ) {
      const list = (expected as { $nin: unknown[] }).$nin;
      if (list.includes(cur)) return false;
    } else if (cur !== expected) {
      return false;
    }
  }
  return true;
}

class MemoryCollection {
  readonly docs: Doc[] = [];

  async createIndex(): Promise<string> {
    return "idx";
  }

  async findOne(filter: Doc): Promise<Doc | null> {
    const found = this.docs.find((d) => matchesFilter(d, filter));
    return found ? { ...found } : null;
  }

  find(filter: Doc) {
    let rows = this.docs.filter((d) => matchesFilter(d, filter)).map((d) => ({ ...d }));
    const cursor = {
      sort(spec: Record<string, 1 | -1>) {
        const entries = Object.entries(spec);
        rows.sort((a, b) => {
          for (const [k, dir] of entries) {
            const av = String(a[k] ?? "");
            const bv = String(b[k] ?? "");
            if (av < bv) return dir === 1 ? -1 : 1;
            if (av > bv) return dir === 1 ? 1 : -1;
          }
          return 0;
        });
        return cursor;
      },
      skip(n: number) {
        rows = rows.slice(n);
        return cursor;
      },
      limit(n: number) {
        rows = rows.slice(0, n);
        return cursor;
      },
      async toArray() {
        return rows;
      },
    };
    return cursor;
  }

  async countDocuments(filter: Doc): Promise<number> {
    return this.docs.filter((d) => matchesFilter(d, filter)).length;
  }

  async insertOne(doc: Doc) {
    this.docs.push({ ...doc });
    return { acknowledged: true };
  }

  async updateOne(
    filter: Doc,
    update: { $set?: Doc; $setOnInsert?: Doc },
    options?: { upsert?: boolean }
  ) {
    const idx = this.docs.findIndex((d) => matchesFilter(d, filter));
    if (idx >= 0) {
      this.docs[idx] = {
        ...this.docs[idx],
        ...(update.$set ?? {}),
      };
      return { matchedCount: 1, modifiedCount: 1 };
    }
    if (options?.upsert) {
      this.docs.push({
        ...filter,
        ...(update.$setOnInsert ?? {}),
        ...(update.$set ?? {}),
      });
      return { matchedCount: 0, upsertedCount: 1 };
    }
    return { matchedCount: 0, modifiedCount: 0 };
  }

  async bulkWrite(
    ops: Array<{
      updateOne: {
        filter: Doc;
        update: { $set?: Doc; $setOnInsert?: Doc };
        upsert?: boolean;
      };
    }>
  ) {
    for (const op of ops) {
      await this.updateOne(
        op.updateOne.filter,
        op.updateOne.update,
        { upsert: op.updateOne.upsert }
      );
    }
    return { ok: 1 };
  }

  async deleteOne(filter: Doc) {
    const idx = this.docs.findIndex((d) => matchesFilter(d, filter));
    if (idx < 0) return { deletedCount: 0 };
    this.docs.splice(idx, 1);
    return { deletedCount: 1 };
  }

  async deleteMany(filter: Doc) {
    const before = this.docs.length;
    for (let i = this.docs.length - 1; i >= 0; i -= 1) {
      if (matchesFilter(this.docs[i], filter)) {
        this.docs.splice(i, 1);
      }
    }
    return { deletedCount: before - this.docs.length };
  }
}

class MemoryDb {
  readonly databaseName: string;
  private readonly cols = new Map<string, MemoryCollection>();

  constructor(name: string) {
    this.databaseName = name;
  }

  collection(name: string): MemoryCollection {
    let col = this.cols.get(name);
    if (!col) {
      col = new MemoryCollection();
      this.cols.set(name, col);
    }
    return col;
  }

  clearAll() {
    this.cols.clear();
  }
}

const platformMemoryDb = new MemoryDb("adstudiox_platform_test");
const byosMemoryDb = new MemoryDb("adstudiox_byos_test");

vi.mock("@/Backend/DB/mongodb", () => ({
  getPlatformDb: async () => platformMemoryDb,
  getDb: async () => platformMemoryDb,
  isPlatformMongoConfigured: () => true,
  isMongoConfigured: () => true,
}));

vi.mock("@/Backend/DB/clientByosDb", () => ({
  getClientByosDbContext: async () => ({
    db: byosMemoryDb,
    dbName: byosMemoryDb.databaseName,
    orgId: "org_test",
    acceptedWorkspaceIds: ["ws_1"],
    acceptedWorkspaceObjectIds: [],
  }),
}));

vi.mock("@/Backend/Security/crypto", () => ({
  encryptSecret: (val: string) => `enc:${val}`,
  decryptSecret: (val: string) =>
    val.startsWith("enc:") ? val.slice(4) : val,
}));

import {
  computeDefaultSelectedColumns,
  deleteAllImportedCrmDataForProvider,
  deleteCrmAppConfig,
  deleteCrmConnection,
  exportImportedReportCsv,
  getCrmAppConfig,
  getCrmConnection,
  getImportedCrmReportDetails,
  importCrmReportToWorkspace,
  importCsvLeadsToWorkspace,
  listCrmImportHistory,
  listHubSpotReports,
  listImportedCrmReports,
  maskCrmClientId,
  previewCrmReportBeforeImport,
  resolveWorkspaceHubSpotConfig,
  resolveWorkspaceZohoConfig,
  sanitizeAndDeduplicateLeads,
  updateImportedReportColumns,
  upsertCrmAppConfig,
  upsertCrmConnection,
} from "@/Backend/CRM";

describe("Dynamic CRM Setup, Selective Report Import, and Column Ordering", () => {
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    platformMemoryDb.clearAll();
    byosMemoryDb.clearAll();
    delete process.env.HUBSPOT_CLIENT_ID;
    delete process.env.HUBSPOT_CLIENT_SECRET;
    delete process.env.ZOHO_CLIENT_ID;
    delete process.env.ZOHO_CLIENT_SECRET;
  });

  afterEach(() => {
    process.env = { ...origEnv };
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it("computes prioritized default columns and masks client IDs", () => {
    expect(maskCrmClientId("hs_client_123456_abcd")).toBe("hs_cli...abcd");
    expect(maskCrmClientId("short_id")).toBe("short_id");

    const fields: CrmFieldDefinition[] = [
      { key: "custom_tier", label: "Custom Tier", sampleValue: "Enterprise" },
      { key: "email", label: "Email", sampleValue: "priya@acme.io" },
      { key: "firstname", label: "First Name", sampleValue: "Priya" },
      { key: "company", label: "Company", sampleValue: "Acme" },
      { key: "phone", label: "Phone", sampleValue: "+91-9999" },
      { key: "hs_lead_status", label: "Lead Status", sampleValue: "NEW" },
    ];

    const defaults = computeDefaultSelectedColumns(fields, 5);
    expect(defaults).toEqual([
      "firstname",
      "email",
      "phone",
      "company",
      "hs_lead_status",
    ]);
  });

  it("prefers workspace-saved encrypted CRM app credentials over server env and clears cleanly", async () => {
    process.env.HUBSPOT_CLIENT_ID = "env_hubspot_id";
    process.env.HUBSPOT_CLIENT_SECRET = "env_hubspot_secret";

    const envResolved = await resolveWorkspaceHubSpotConfig(
      "ws_1",
      "https://app.test"
    );
    expect(envResolved.source).toBe("env");
    expect(envResolved.clientId).toBe("env_hubspot_id");

    await upsertCrmAppConfig({
      workspaceId: "ws_1",
      provider: "hubspot",
      clientId: "tenant_hubspot_id",
      clientSecret: "tenant_hubspot_secret",
      userId: "user_1",
    });

    const wsResolved = await resolveWorkspaceHubSpotConfig(
      "ws_1",
      "https://app.test"
    );
    expect(wsResolved.source).toBe("workspace");
    expect(wsResolved.clientId).toBe("tenant_hubspot_id");
    expect(wsResolved.clientSecret).toBe("tenant_hubspot_secret");

    await upsertCrmAppConfig({
      workspaceId: "ws_1",
      provider: "zoho",
      clientId: "tenant_zoho_id",
      clientSecret: "tenant_zoho_secret",
      region: "eu",
      userId: "user_1",
    });
    const zohoResolved = await resolveWorkspaceZohoConfig(
      "ws_1",
      "https://app.test"
    );
    expect(zohoResolved.region).toBe("eu");
    expect(zohoResolved.accountsHost).toBe("https://accounts.zoho.eu");

    await deleteCrmAppConfig("ws_1", "hubspot");
    const afterDelete = await getCrmAppConfig("ws_1", "hubspot");
    expect(afterDelete).toBeNull();
  });

  it("discovers HubSpot reports by Sales Rep without pulling rows, imports only selected Rep leads, orders columns, exports CSV, and wipes cleanly on disconnect", async () => {
    await upsertCrmAppConfig({
      workspaceId: "ws_1",
      provider: "hubspot",
      clientId: "hs_app_1",
      clientSecret: "hs_sec_1",
      userId: "user_1",
    });
    await upsertCrmConnection({
      workspaceId: "ws_1",
      provider: "hubspot",
      accessToken: "hs_token_abc",
      refreshToken: "hs_refresh_abc",
      accessTokenExpiresAt: new Date(Date.now() + 3600_000),
      accountLabel: "Portal 777",
      connectedByUserId: "user_1",
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const bodyStr = typeof init?.body === "string" ? init.body : "";

      if (url.includes("/crm/v3/owners")) {
        return new Response(
          JSON.stringify({
            results: [
              { id: "rep1", firstName: "Rep", lastName: "One", email: "rep1@acme.com" },
              { id: "rep2", firstName: "Rep", lastName: "Two", email: "rep2@acme.com" },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.includes("/crm/v3/lists/search")) {
        return new Response(
          JSON.stringify({
            lists: [
              { listId: "list_vip", name: "VIP Buyers", processingType: "DYNAMIC", additionalProperties: { hs_list_size: 45 } },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.includes("/crm/v3/properties/contacts")) {
        return new Response(
          JSON.stringify({
            results: [
              { name: "firstname", label: "First Name", type: "string" },
              { name: "lastname", label: "Last Name", type: "string" },
              { name: "email", label: "Email", type: "string" },
              { name: "company", label: "Company", type: "string" },
              { name: "city", label: "City", type: "string" },
              { name: "custom_budget", label: "Annual Budget", type: "number" },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.includes("/crm/v3/objects/contacts/search")) {
        const parsed = bodyStr ? JSON.parse(bodyStr) : {};
        const limit = parsed.limit ?? 100;
        const filters = parsed.filterGroups?.[0]?.filters ?? [];
        const ownerFilter = filters.find(
          (f: { propertyName?: string }) => f.propertyName === "hubspot_owner_id"
        );

        // Discovery counts (limit === 1)
        if (limit === 1) {
          if (!ownerFilter) {
            return new Response(JSON.stringify({ total: 350, results: [] }), { status: 200 });
          }
          if (ownerFilter.operator === "NOT_HAS_PROPERTY") {
            return new Response(JSON.stringify({ total: 0, results: [] }), { status: 200 });
          }
          if (ownerFilter.value === "rep1") {
            return new Response(JSON.stringify({ total: 2, results: [] }), { status: 200 });
          }
          if (ownerFilter.value === "rep2") {
            return new Response(JSON.stringify({ total: 250, results: [] }), { status: 200 });
          }
        }

        // Full selective import for rep1 ONLY
        if (ownerFilter?.value === "rep1") {
          return new Response(
            JSON.stringify({
              total: 2,
              results: [
                {
                  id: "c_101",
                  properties: {
                    firstname: "Asha",
                    lastname: "Patel",
                    email: "asha@example.com",
                    company: "Acme Corp",
                    city: "Bengaluru",
                    custom_budget: "50000",
                    hubspot_owner_id: "rep1",
                  },
                },
                {
                  id: "c_102",
                  properties: {
                    firstname: "Vikram",
                    lastname: "Rao",
                    email: "vikram@example.com",
                    company: "Zenith Labs",
                    city: "Mumbai",
                    custom_budget: "85000",
                    hubspot_owner_id: "rep1",
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }

        throw new Error(`Unexpected full fetch for non-selected filter: ${bodyStr}`);
      }

      return new Response(JSON.stringify({}), { status: 404 });
    }) as typeof fetch;

    // 1. Discover reports with counts (rep1 has 2, rep2 has 250, all has 350, list has 45)
    const reports = await listHubSpotReports("ws_1");
    expect(reports.find((r) => r.reportId === "owner:rep1")?.leadCount).toBe(2);
    expect(reports.find((r) => r.reportId === "owner:rep2")?.leadCount).toBe(250);
    expect(reports.find((r) => r.reportId === "list:list_vip")?.leadCount).toBe(45);

    // 1b. Preview report fields BEFORE saving — must NOT store anything in DB yet
    const preview = await previewCrmReportBeforeImport({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
    });
    expect(preview.totalCount).toBe(2);
    expect(preview.availableFields.some((f) => f.key === "external_lead_id")).toBe(true);
    expect(preview.availableFields.some((f) => f.key === "id")).toBe(false);
    expect(await listImportedCrmReports("ws_1")).toHaveLength(0);
    expect(await listCrmImportHistory("ws_1")).toHaveLength(0);

    // 2. Import ONLY Rep 1's report with user-customized columns ("Save & Sync to ADX")
    const imported = await importCrmReportToWorkspace({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
      reportName: "Rep One",
      reportType: "owner_rep",
      selectedColumns: ["external_lead_id", "firstname", "email", "custom_budget"],
    });

    expect(imported.report.importedCount).toBe(2);
    expect(imported.report.selectedColumns).toEqual([
      "external_lead_id",
      "firstname",
      "email",
      "custom_budget",
    ]);
    expect(imported.report.availableFields.some((f) => f.key === "custom_budget")).toBe(true);

    // 3. Customize column selection & exact left-to-right order: #1 Custom Budget, #2 Email, #3 City
    const updated = await updateImportedReportColumns({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
      selectedColumns: ["custom_budget", "email", "city"],
    });
    expect(updated.selectedColumns).toEqual(["custom_budget", "email", "city"]);

    // 4. Verify CSV export respects exact #1 -> #2 -> #3 order plus traceability columns
    const exported = await exportImportedReportCsv({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
    });
    const cleanCsv = exported.csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
    expect(cleanCsv[0]).toBe(
      "Annual Budget,Email,City,Source Report / File,Imported Date & Time"
    );
    expect(cleanCsv[1]).toContain("Rep One");
    expect(cleanCsv.some((line) => line.startsWith("50000,asha@example.com,Bengaluru,Rep One,"))).toBe(true);
    expect(cleanCsv.some((line) => line.startsWith("85000,vikram@example.com,Mumbai,Rep One,"))).toBe(true);

    // 5. Re-sync preserves user's custom column order & records import history
    const resynced = await importCrmReportToWorkspace({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
      reportName: "Rep One",
      reportType: "owner_rep",
    });
    expect(resynced.report.selectedColumns).toEqual(["custom_budget", "email", "city"]);
    expect(resynced.historyEntry.updatedCount).toBe(2);

    const history = await listCrmImportHistory("ws_1");
    expect(history.length).toBe(2);
    expect(history[0]?.reportName).toBe("Rep One");

    // 6. Search filtering works on imported fields
    const searched = await getImportedCrmReportDetails({
      workspaceId: "ws_1",
      provider: "hubspot",
      reportId: "owner:rep1",
      search: "Zenith",
    });
    expect(searched?.total).toBe(1);
    expect(searched?.leads[0]?.email).toBe("vikram@example.com");

    // 7. Disconnect cleanly wipes tokens, app credentials, imported reports & leads
    await Promise.all([
      deleteCrmConnection("ws_1", "hubspot"),
      deleteCrmAppConfig("ws_1", "hubspot"),
      deleteAllImportedCrmDataForProvider("ws_1", "hubspot"),
    ]);

    expect(await getCrmConnection("ws_1", "hubspot")).toBeNull();
    expect(await getCrmAppConfig("ws_1", "hubspot")).toBeNull();
    expect(
      await getImportedCrmReportDetails({
        workspaceId: "ws_1",
        provider: "hubspot",
        reportId: "owner:rep1",
      })
    ).toBeNull();
  });

  it("validates, deduplicates, imports CSV files with traceability, and supports ALL-leads query", async () => {
    const batch = sanitizeAndDeduplicateLeads([
      {
        externalLeadId: "z_100",
        email: "  Chau@Example.com ",
        displayName: "Chau Kitzman",
        fields: { First_Name: "Chau", Last_Name: "Kitzman", Email: "Chau@Example.com" },
      },
      {
        externalLeadId: "z_100",
        email: "chau@example.com",
        displayName: "Chau Duplicate",
        fields: { First_Name: "Chau" },
      },
      {
        externalLeadId: "",
        email: "invalid-email",
        displayName: null,
        fields: {},
      },
    ]);

    expect(batch.leads).toHaveLength(1);
    expect(batch.leads[0]?.fields.external_lead_id).toBe("z_100");
    expect(batch.leads[0]?.email).toBe("chau@example.com");
    expect(batch.duplicateCount).toBe(1);
    expect(batch.skippedInvalidCount).toBe(1);

    const csvText = [
      "Zoho Lead ID,First Name,Last Name,Email,Phone,Company,Lead Status",
      "zl_1,Priya,Nair,priya@acme.io,9998887776,Acme Corp,Qualified",
      "zl_1,Priya,Nair,priya@acme.io,9998887776,Acme Corp,Qualified",
      "zl_2,Rohan,Sharma,rohan@beta.io,8887776665,Beta Inc,Contacted",
    ].join("\n");

    const csvRes = await importCsvLeadsToWorkspace({
      workspaceId: "ws_1",
      filename: "zoho-march-leads.csv",
      csvText,
    });

    expect(csvRes.report.importedCount).toBe(2);
    expect(csvRes.historyEntry.sourceKind).toBe("csv_file");
    expect(csvRes.historyEntry.duplicateCount).toBe(1);
    expect(csvRes.historyEntry.reportName).toBe("zoho-march-leads.csv");

    const allView = await getImportedCrmReportDetails({
      workspaceId: "ws_1",
      reportId: "ALL",
    });
    expect(allView?.total).toBe(2);
    expect(allView?.leads[0]?.reportName).toBe("zoho-march-leads.csv");
  });
});

