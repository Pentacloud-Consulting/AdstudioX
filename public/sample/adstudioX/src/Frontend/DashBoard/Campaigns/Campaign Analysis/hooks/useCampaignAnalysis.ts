"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchCampaignAnalysisApi } from "../services/analysis.api";
import type {
  ApiErrorShape,
  CampaignAnalysisDto,
} from "../types/analysis.types";

export function useCampaignAnalysis(campaignId: string) {
  const [data, setData] = useState<CampaignAnalysisDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ApiErrorShape | null>(null);

  const load = useCallback(
    async (forceRefresh = false) => {
      if (!campaignId) return;
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const res = await fetchCampaignAnalysisApi(campaignId, forceRefresh);
      if (res.ok) {
        setData(res.data);
      } else {
        setError(res.error);
      }

      setLoading(false);
      setRefreshing(false);
    },
    [campaignId]
  );

  useEffect(() => {
    let active = true;
    if (!campaignId) return;

    fetchCampaignAnalysisApi(campaignId, false)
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
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [campaignId]);

  return {
    data,
    loading,
    refreshing,
    error,
    reload: () => load(false),
    refresh: () => load(true),
  };
}

