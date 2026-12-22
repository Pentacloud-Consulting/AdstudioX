import type {
  ApiErrorShape,
  SentimentsFilterState,
  SentimentsOverviewDto,
} from "../types/sentiments.types";

export async function fetchCampaignsSentimentApi(
  filters: SentimentsFilterState
): Promise<
  | { ok: true; data: SentimentsOverviewDto }
  | { ok: false; error: ApiErrorShape }
> {
  try {
    const qs = new URLSearchParams();
    qs.set("channel", filters.channel);
    if (filters.from) qs.set("from", filters.from);
    if (filters.to) qs.set("to", filters.to);
    if (filters.campaignIds.length > 0) {
      qs.set("campaignIds", filters.campaignIds.slice(0, 10).join(","));
    }

    const res = await fetch(`/api/campaigns/sentiments?${qs.toString()}`, {
      cache: "no-store",
    });
    const json = (await res.json()) as {
      ok?: boolean;
      data?: SentimentsOverviewDto;
      error?: ApiErrorShape;
    };
    if (!res.ok || !json.ok || !json.data) {
      return {
        ok: false,
        error: json.error ?? {
          code: "classification_failed",
          message: "Could not load campaign sentiments overview.",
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
          err instanceof Error
            ? err.message
            : "Network error loading sentiments.",
      },
    };
  }
}

