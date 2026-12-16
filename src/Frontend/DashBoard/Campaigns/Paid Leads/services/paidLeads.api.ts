import type {
  LeadFormDto,
  LeadFormFieldDto,
  PaidAdAspectRatioDto,
  PaidLeadDto,
  PaidLeadStatus,
  PaidLeadsOverviewDto,
  PaidPlacementTargetDto,
} from "../types/paidLeads.types";

export async function fetchPaidLeadsOverviewApi(params: {
  campaignId?: string;
  status?: PaidLeadStatus | "all";
}): Promise<
  { ok: true; data: PaidLeadsOverviewDto } | { ok: false; message: string }
> {
  try {
    const qs = new URLSearchParams();
    if (params.campaignId) qs.set("campaignId", params.campaignId);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    const res = await fetch(`/api/campaigns/paid/leads?${qs.toString()}`, {
      cache: "no-store",
    });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: PaidLeadsOverviewDto;
      error?: { message?: string };
    };
    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        message: json.error?.message ?? "Failed to load Paid Leads.",
      };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error loading leads.",
    };
  }
}

export async function updateLeadStatusApi(
  id: string,
  status: PaidLeadStatus
): Promise<{ ok: true; lead: PaidLeadDto } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/campaigns/paid/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      lead?: PaidLeadDto;
      error?: { message?: string };
    };
    if (!res.ok || !json.ok || !json.lead) {
      return { ok: false, message: json.error?.message ?? "Failed to update lead." };
    }
    return { ok: true, lead: json.lead };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error updating lead.",
    };
  }
}

export async function createLeadFormApi(payload: {
  campaignId?: string;
  channel?: "facebook" | "instagram" | "linkedin";
  name: string;
  headline: string;
  subtitle?: string;
  primaryText?: string;
  description?: string;
  mediaAssetId?: string;
  fields?: LeadFormFieldDto[];
  ctaType?:
    | "SIGN_UP"
    | "LEARN_MORE"
    | "GET_QUOTE"
    | "APPLY_NOW"
    | "CONTACT_US"
    | "SEND_MESSAGE";
  ctaLabel?: string;
  placementTarget?: PaidPlacementTargetDto;
  fbAspectRatio?: PaidAdAspectRatioDto;
  igAspectRatio?: PaidAdAspectRatioDto;
  privacyPolicyUrl?: string;
  thankYouMessage?: string;
}): Promise<{ ok: true; form: LeadFormDto } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/campaigns/paid/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      form?: LeadFormDto;
      error?: { message?: string };
    };
    if (!res.ok || !json.ok || !json.form) {
      return { ok: false, message: json.error?.message ?? "Could not create form." };
    }
    return { ok: true, form: json.form };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error creating form.",
    };
  }
}

export async function deleteLeadFormApi(id: string): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/campaigns/paid/forms?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncMetaLeadsApi(payload: {
  pageId: string;
  campaignId?: string;
}): Promise<
  | { ok: true; syncedCount: number; formsChecked: number }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch("/api/campaigns/paid/leads/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: { syncedCount: number; formsChecked: number };
      error?: { message?: string };
    };
    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        message: json.error?.message ?? "Could not sync Meta leads.",
      };
    }
    return { ok: true, ...json.data };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Network error syncing Meta leads.",
    };
  }
}

