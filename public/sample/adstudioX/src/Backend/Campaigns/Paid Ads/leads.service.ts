import crypto from "crypto";
import { Db, ObjectId } from "mongodb";
import {
  getCampaignById,
  listCampaigns,
  updateCampaign,
} from "@/Backend/Campaigns/All Campaigns";
import {
  findActiveClientByosDbByCollectionMatch,
  getClientByosDbContext,
} from "@/Backend/DB/clientByosDb";
import { getCollections, type MediaAssetDoc } from "@/Backend/DB/models";
import { sanitizeMediaAsset } from "@/Backend/Media/storage";
import { metaGraphFetch } from "@/Backend/Meta/graphClient";
import { decryptSecret } from "@/Backend/Security/crypto";
import { CampaignAnalysisServiceError } from "../Campaign Analysis/analysis.types";
import type {
  LeadFormField,
  LeadFormRecord,
  PaidAdAspectRatio,
  PaidCtaType,
  PaidDailyMetricPoint,
  PaidLeadRecord,
  PaidLeadStatus,
  PaidLeadsOverview,
  PaidPlacementTarget,
  PublicLeadFormDto,
} from "./paid.types";

const FORMS_COLLECTION = "paid_lead_forms";
const LEADS_COLLECTION = "paid_leads";

type StoredLeadFormDoc = LeadFormRecord & { _id?: ObjectId };
type StoredPaidLeadDoc = PaidLeadRecord & { _id?: ObjectId };

export const DEFAULT_LEAD_FORM_FIELDS: LeadFormField[] = [
  { key: "full_name", label: "Full Name", type: "text", required: true },
  { key: "email", label: "Email Address", type: "email", required: true },
  { key: "phone", label: "Phone / WhatsApp Number", type: "tel", required: true },
];

async function buildSignedAssetPreview(
  assetId?: string,
  byosDb?: Db | null
): Promise<{ url?: string; kind?: "image" | "video" | "gif" }> {
  if (!assetId || !ObjectId.isValid(assetId) || !byosDb) {
    return {};
  }
  const doc = await byosDb
    .collection<MediaAssetDoc>("media_assets")
    .findOne({ _id: new ObjectId(assetId) });
  if (!doc) return {};

  const { previewUrl } = sanitizeMediaAsset(doc);
  const kind: "image" | "video" | "gif" =
    doc.mimeType === "image/gif"
      ? "gif"
      : doc.mediaType === "video"
      ? "video"
      : "image";
  return { url: previewUrl, kind };
}

export async function listLeadForms(
  workspaceId: string,
  campaignId?: string
): Promise<LeadFormRecord[]> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (!byos) return [];
  const filter: Record<string, unknown> = {
    workspaceId: { $in: byos.acceptedWorkspaceIds },
  };
  if (campaignId) filter.campaignId = campaignId;

  return byos.db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
}

export async function createLeadForm(input: {
  workspaceId: string;
  campaignId?: string;
  channel?: "facebook" | "instagram" | "linkedin";
  name: string;
  headline: string;
  subtitle?: string;
  primaryText?: string;
  description?: string;
  mediaAssetId?: string;
  fields?: LeadFormField[];
  ctaType?: PaidCtaType;
  ctaLabel?: string;
  placementTarget?: PaidPlacementTarget;
  fbAspectRatio?: PaidAdAspectRatio;
  igAspectRatio?: PaidAdAspectRatio;
  privacyPolicyUrl?: string;
  thankYouMessage?: string;
  metaFormId?: string;
}): Promise<LeadFormRecord> {
  const byos = await getClientByosDbContext({ workspaceId: input.workspaceId });
  if (!byos) {
    throw new CampaignAnalysisServiceError(
      "no_connection",
      "Connect your MongoDB database under Storage → MongoDB before creating Lead Forms.",
      400
    );
  }

  let campaignName: string | undefined;
  let channel = input.channel ?? "facebook";
  if (input.campaignId) {
    const camp = await getCampaignById(input.workspaceId, input.campaignId);
    if (!camp) {
      throw new CampaignAnalysisServiceError(
        "not_found",
        "Linked campaign not found in this workspace.",
        404
      );
    }
    campaignName = camp.name;
    channel = camp.channel;
  }

  const assetPreview = await buildSignedAssetPreview(input.mediaAssetId, byos.db);
  const now = new Date().toISOString();
  const record: LeadFormRecord = {
    id: crypto.randomUUID(),
    workspaceId: input.workspaceId,
    ...(input.campaignId ? { campaignId: input.campaignId, campaignName } : {}),
    channel,
    name: input.name.trim(),
    headline: input.headline.trim(),
    ...(input.subtitle?.trim() ? { subtitle: input.subtitle.trim() } : {}),
    ...(input.primaryText?.trim()
      ? { primaryText: input.primaryText.trim() }
      : {}),
    description: (input.description ?? "").trim(),
    ...(input.mediaAssetId ? { mediaAssetId: input.mediaAssetId } : {}),
    ...(assetPreview.url
      ? { mediaPreviewUrl: assetPreview.url, mediaKind: assetPreview.kind }
      : {}),
    fields:
      input.fields && input.fields.length > 0
        ? input.fields
        : DEFAULT_LEAD_FORM_FIELDS,
    ctaType: input.ctaType ?? "SIGN_UP",
    ctaLabel: (input.ctaLabel || "Submit Details").trim(),
    ...(input.placementTarget ? { placementTarget: input.placementTarget } : {}),
    ...(input.fbAspectRatio ? { fbAspectRatio: input.fbAspectRatio } : {}),
    ...(input.igAspectRatio ? { igAspectRatio: input.igAspectRatio } : {}),
    ...(input.privacyPolicyUrl?.trim()
      ? { privacyPolicyUrl: input.privacyPolicyUrl.trim() }
      : {}),
    thankYouMessage: (
      input.thankYouMessage ||
      "Thanks! Our team received your details and will reach out shortly."
    ).trim(),
    ...(input.metaFormId ? { metaFormId: input.metaFormId } : {}),
    leadsCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await byos.db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .insertOne({ ...record });

  if (input.campaignId) {
    await updateCampaign({
      workspaceId: input.workspaceId,
      campaignId: input.campaignId,
      leadFormId: record.id,
      leadFormName: record.name,
      headline: record.headline,
      ...(record.subtitle ? { subtitle: record.subtitle } : {}),
      ...(record.primaryText ? { primaryText: record.primaryText } : {}),
      ...(record.ctaType ? { ctaType: record.ctaType } : {}),
      ...(record.placementTarget
        ? { placementTarget: record.placementTarget }
        : {}),
      ...(record.fbAspectRatio ? { fbAspectRatio: record.fbAspectRatio } : {}),
      ...(record.igAspectRatio ? { igAspectRatio: record.igAspectRatio } : {}),
      ...(input.mediaAssetId ? { mediaAssetId: input.mediaAssetId } : {}),
    }).catch(() => {});
  }

  return record;
}

export async function deleteLeadForm(
  workspaceId: string,
  formId: string
): Promise<boolean> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (!byos) return false;
  const res = await byos.db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .deleteOne({
      workspaceId: { $in: byos.acceptedWorkspaceIds },
      id: formId,
    });
  return res.deletedCount > 0;
}

export async function getPublicLeadFormById(
  formId: string
): Promise<PublicLeadFormDto | null> {
  if (!formId.trim()) return null;
  const db = await findActiveClientByosDbByCollectionMatch(FORMS_COLLECTION, {
    id: formId.trim(),
  });
  if (!db) return null;

  const doc = await db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .findOne({ id: formId.trim() }, { projection: { _id: 0 } });

  if (!doc) return null;

  const refreshedPreview = doc.mediaAssetId
    ? await buildSignedAssetPreview(doc.mediaAssetId, db)
    : {};

  return {
    id: doc.id,
    name: doc.name,
    headline: doc.headline,
    ...(doc.subtitle ? { subtitle: doc.subtitle } : {}),
    ...(doc.primaryText ? { primaryText: doc.primaryText } : {}),
    description: doc.description,
    campaignName: doc.campaignName,
    channel: doc.channel,
    mediaPreviewUrl: refreshedPreview.url ?? doc.mediaPreviewUrl,
    mediaKind: refreshedPreview.kind ?? doc.mediaKind,
    fields: doc.fields,
    ctaType: doc.ctaType ?? "SIGN_UP",
    ctaLabel: doc.ctaLabel,
    ...(doc.placementTarget ? { placementTarget: doc.placementTarget } : {}),
    ...(doc.fbAspectRatio ? { fbAspectRatio: doc.fbAspectRatio } : {}),
    ...(doc.igAspectRatio ? { igAspectRatio: doc.igAspectRatio } : {}),
    privacyPolicyUrl: doc.privacyPolicyUrl,
    thankYouMessage: doc.thankYouMessage,
  };
}

export async function submitPublicLead(input: {
  formId: string;
  fullName?: string;
  email?: string;
  phone?: string;
  answers?: Record<string, string>;
}): Promise<{ id: string; thankYouMessage: string }> {
  const db = input.formId.trim()
    ? await findActiveClientByosDbByCollectionMatch(FORMS_COLLECTION, {
        id: input.formId.trim(),
      })
    : null;

  if (!db) {
    throw new CampaignAnalysisServiceError(
      "not_found",
      "This lead form no longer exists or its workspace storage is disconnected.",
      404
    );
  }

  const form = await db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .findOne({ id: input.formId.trim() }, { projection: { _id: 0 } });

  if (!form) {
    throw new CampaignAnalysisServiceError(
      "not_found",
      "This lead form no longer exists.",
      404
    );
  }

  const cleanAnswers: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.answers ?? {})) {
    if (typeof v === "string" && v.trim()) {
      cleanAnswers[k.slice(0, 60)] = v.trim().slice(0, 500);
    }
  }

  const fullName = (input.fullName || cleanAnswers.full_name || "").trim();
  const email = (input.email || cleanAnswers.email || "").trim();
  const phone = (input.phone || cleanAnswers.phone || "").trim();

  if (!fullName && !email && !phone) {
    throw new CampaignAnalysisServiceError(
      "validation_error",
      "Please enter your Name, Email, or Phone number to submit.",
      400
    );
  }

  const now = new Date().toISOString();
  const lead: PaidLeadRecord = {
    id: crypto.randomUUID(),
    workspaceId: form.workspaceId,
    ...(form.campaignId
      ? { campaignId: form.campaignId, campaignName: form.campaignName }
      : {}),
    formId: form.id,
    formName: form.name,
    channel: form.channel,
    source: "adstudiox_form",
    fullName: fullName || "Anonymous Lead",
    email,
    phone,
    answers: cleanAnswers,
    status: "new",
    createdAt: now,
    updatedAt: now,
  };

  await db.collection<StoredPaidLeadDoc>(LEADS_COLLECTION).insertOne({ ...lead });
  await db
    .collection<StoredLeadFormDoc>(FORMS_COLLECTION)
    .updateOne(
      { id: form.id, workspaceId: form.workspaceId },
      { $inc: { leadsCount: 1 }, $set: { updatedAt: now } }
    );

  return {
    id: lead.id,
    thankYouMessage: form.thankYouMessage,
  };
}

export async function listPaidLeadsOverview(
  workspaceId: string,
  filters?: { campaignId?: string; status?: PaidLeadStatus | "all" }
): Promise<PaidLeadsOverview> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (!byos) {
    return {
      totals: {
        totalLeads: 0,
        newLeads: 0,
        qualifiedLeads: 0,
        activeForms: 0,
        totalPlannedBudget: 0,
      },
      leads: [],
      forms: [],
    };
  }

  const leadFilter: Record<string, unknown> = {
    workspaceId: { $in: byos.acceptedWorkspaceIds },
  };
  if (filters?.campaignId) leadFilter.campaignId = filters.campaignId;
  if (filters?.status && filters.status !== "all") {
    leadFilter.status = filters.status;
  }

  const [leads, forms, allCampaigns] = await Promise.all([
    byos.db
      .collection<StoredPaidLeadDoc>(LEADS_COLLECTION)
      .find(leadFilter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(250)
      .toArray(),
    listLeadForms(workspaceId, filters?.campaignId),
    listCampaigns({ workspaceId }),
  ]);

  const paidCampaigns = allCampaigns.filter((c) => {
    if (filters?.campaignId && c.id !== filters.campaignId) return false;
    return c.campaignType === "paid";
  });

  const totalPlannedBudget = paidCampaigns.reduce(
    (sum, c) => sum + (Number.isFinite(c.budget) ? c.budget : 0),
    0
  );

  return {
    totals: {
      totalLeads: leads.length,
      newLeads: leads.filter((l) => l.status === "new").length,
      qualifiedLeads: leads.filter((l) => l.status === "qualified").length,
      activeForms: forms.length,
      totalPlannedBudget,
    },
    leads,
    forms,
  };
}

export async function updatePaidLeadStatus(
  workspaceId: string,
  leadId: string,
  status: PaidLeadStatus
): Promise<PaidLeadRecord | null> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (!byos) return null;
  const updated = await byos.db
    .collection<StoredPaidLeadDoc>(LEADS_COLLECTION)
    .findOneAndUpdate(
      { workspaceId: { $in: byos.acceptedWorkspaceIds }, id: leadId },
      { $set: { status, updatedAt: new Date().toISOString() } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
  return updated ?? null;
}

export async function syncMetaInstantLeads(params: {
  workspaceId: string;
  pageId: string;
  campaignId?: string;
}): Promise<{ syncedCount: number; formsChecked: number }> {
  const byos = await getClientByosDbContext({ workspaceId: params.workspaceId });
  if (!byos || !ObjectId.isValid(params.workspaceId)) {
    throw new CampaignAnalysisServiceError(
      "no_connection",
      "Connect your MongoDB database under Storage → MongoDB first before syncing Meta leads.",
      400
    );
  }

  const { socialConnections } = await getCollections();
  const pageConn = await socialConnections.findOne({
    workspaceId: new ObjectId(params.workspaceId),
    platform: "facebook",
    status: "connected",
    externalAccountId: params.pageId.trim(),
  });

  if (!pageConn) {
    throw new CampaignAnalysisServiceError(
      "no_account",
      "Connected Facebook Page not found in this workspace.",
      400
    );
  }

  const pageToken = decryptSecret(pageConn.encryptedAccessToken);
  const camp = params.campaignId
    ? await getCampaignById(params.workspaceId, params.campaignId)
    : null;

  const formsRes = await metaGraphFetch<{
    data?: Array<{ id?: string; name?: string }>;
  }>(`/${pageConn.externalAccountId}/leadgen_forms`, {
    host: "facebook",
    method: "GET",
    query: { fields: "id,name", limit: 25 },
    accessToken: pageToken,
  }).catch(() => {
    throw new CampaignAnalysisServiceError(
      "missing_permission",
      "Authorize leads_retrieval permission on your Meta App or Marketing Token to sync Meta Instant Form leads.",
      403
    );
  });

  const metaForms = formsRes.data ?? [];
  const db = byos.db;
  let syncedCount = 0;

  for (const mf of metaForms) {
    if (!mf.id) continue;
    const leadsRes = await metaGraphFetch<{
      data?: Array<{
        id?: string;
        created_time?: string;
        field_data?: Array<{ name?: string; values?: string[] }>;
      }>;
    }>(`/${mf.id}/leads`, {
      host: "facebook",
      method: "GET",
      query: { fields: "id,created_time,field_data", limit: 100 },
      accessToken: pageToken,
    }).catch(() => ({ data: [] }));

    for (const rawLead of leadsRes.data ?? []) {
      if (!rawLead.id) continue;
      const exists = await db
        .collection<StoredPaidLeadDoc>(LEADS_COLLECTION)
        .findOne({
          workspaceId: { $in: byos.acceptedWorkspaceIds },
          externalLeadId: rawLead.id,
        });
      if (exists) continue;

      const answers: Record<string, string> = {};
      for (const fd of rawLead.field_data ?? []) {
        if (fd.name && Array.isArray(fd.values) && fd.values[0]) {
          answers[fd.name] = String(fd.values[0]);
        }
      }

      const fullName =
        answers.full_name ||
        `${answers.first_name ?? ""} ${answers.last_name ?? ""}`.trim() ||
        "Meta Lead";
      const email = answers.email || "";
      const phone = answers.phone_number || answers.phone || "";
      const now = rawLead.created_time || new Date().toISOString();

      const record: PaidLeadRecord = {
        id: crypto.randomUUID(),
        workspaceId: params.workspaceId,
        ...(camp ? { campaignId: camp.id, campaignName: camp.name } : {}),
        formId: mf.id,
        formName: mf.name || `Meta Form ${mf.id}`,
        channel: camp?.channel ?? "facebook",
        source: "meta_leadgen",
        externalLeadId: rawLead.id,
        fullName,
        email,
        phone,
        answers,
        status: "new",
        createdAt: now,
        updatedAt: now,
      };

      await db.collection<StoredPaidLeadDoc>(LEADS_COLLECTION).insertOne({
        ...record,
      });
      syncedCount += 1;
    }
  }

  return { syncedCount, formsChecked: metaForms.length };
}

export async function getLocalCampaignLeadsSummary(
  workspaceId: string,
  campaignId: string
): Promise<{
  totalLeads: number;
  dailyByDate: Map<string, number>;
  forms: LeadFormRecord[];
}> {
  const byos = await getClientByosDbContext({ workspaceId });
  if (!byos) {
    return { totalLeads: 0, dailyByDate: new Map(), forms: [] };
  }

  const [leads, forms] = await Promise.all([
    byos.db
      .collection<StoredPaidLeadDoc>(LEADS_COLLECTION)
      .find(
        { workspaceId: { $in: byos.acceptedWorkspaceIds }, campaignId },
        { projection: { createdAt: 1 } }
      )
      .toArray(),
    listLeadForms(workspaceId, campaignId),
  ]);

  const dailyByDate = new Map<string, number>();
  for (const l of leads) {
    const day = (l.createdAt || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      dailyByDate.set(day, (dailyByDate.get(day) ?? 0) + 1);
    }
  }

  return {
    totalLeads: leads.length,
    dailyByDate,
    forms,
  };
}

export function mergeLocalLeadsIntoDailySeries(
  baseDaily: PaidDailyMetricPoint[],
  localDailyMap: Map<string, number>
): PaidDailyMetricPoint[] {
  const byDate = new Map<string, PaidDailyMetricPoint>();
  for (const pt of baseDaily) {
    byDate.set(pt.date, { ...pt });
  }
  for (const [date, count] of localDailyMap.entries()) {
    const existing = byDate.get(date) ?? {
      date,
      spend: 0,
      impressions: 0,
      clicks: 0,
      leads: 0,
    };
    existing.leads += count;
    byDate.set(date, existing);
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

