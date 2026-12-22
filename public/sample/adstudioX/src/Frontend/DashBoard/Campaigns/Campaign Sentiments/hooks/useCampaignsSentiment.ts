"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchCampaignsSentimentApi } from "../services/sentiments.api";
import type {
  ApiErrorShape,
  SentimentsFilterState,
  SentimentsOverviewDto,
} from "../types/sentiments.types";

export function useCampaignsSentiment(filters: SentimentsFilterState) {
  const [data, setData] = useState<SentimentsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiErrorShape | null>(null);

  const idsKey = filters.campaignIds.join(",");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchCampaignsSentimentApi({
      channel: filters.channel,
      from: filters.from,
      to: filters.to,
      campaignIds: idsKey ? idsKey.split(",") : [],
    });
    if (res.ok) {
      setData(res.data);
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, [filters.channel, filters.from, filters.to, idsKey]);

  useEffect(() => {
    let active = true;
    fetchCampaignsSentimentApi({
      channel: filters.channel,
      from: filters.from,
      to: filters.to,
      campaignIds: idsKey ? idsKey.split(",") : [],
    })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters.channel, filters.from, filters.to, idsKey]);

  return { data, loading, error, reload: load };
}

