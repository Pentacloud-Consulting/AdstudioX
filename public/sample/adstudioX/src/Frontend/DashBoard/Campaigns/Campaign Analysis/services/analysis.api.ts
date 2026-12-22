import type {
  ApiErrorShape,
  CampaignAnalysisDto,
} from "../types/analysis.types";

export async function fetchCampaignAnalysisApi(
  campaignId: string,
  refresh = false
): Promise<
  | { ok: true; data: CampaignAnalysisDto }
  | { ok: false; error: ApiErrorShape }
> {
  try {
    const qs = refresh ? "?refresh=1" : "";
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/analysis${qs}`,
      { cache: "no-store" }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      data?: CampaignAnalysisDto;
      error?: ApiErrorShape;
    };
    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        error: json.error ?? {
          code: "timeout",
          message: "Could not load campaign analysis.",
        },
      };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: "timeout",
        message:
          err instanceof Error ? err.message : "Network error loading analysis.",
      },
    };
  }
}

export async function exportCampaignAnalysisApi(
  campaignId: string,
  kinds: Array<"sentiment" | "report">
): Promise<
  | { ok: true; data: { provider: string; writtenCount: number } }
  | { ok: false; error: ApiErrorShape }
> {
  try {
    const res = await fetch(
      `/api/campaigns/${encodeURIComponent(campaignId)}/analysis/export`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kinds }),
      }
    );
    const json = (await res.json()) as {
      ok?: boolean;
      data?: { provider: string; writtenCount: number };
      error?: ApiErrorShape;
    };
    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        error: json.error ?? {
          code: "no_connection",
          message: "Could not export analysis to BYOS storage.",
        },
      };
    }
    return { ok: true, data: json.data };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: "no_connection",
        message:
          err instanceof Error ? err.message : "Network error exporting analysis.",
      },
    };
  }
}

