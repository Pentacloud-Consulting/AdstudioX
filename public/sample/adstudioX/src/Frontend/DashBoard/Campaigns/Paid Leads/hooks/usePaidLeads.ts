"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchPaidLeadsOverviewApi } from "../services/paidLeads.api";
import type {
  PaidLeadStatus,
  PaidLeadsOverviewDto,
} from "../types/paidLeads.types";

export function usePaidLeads(
  campaignId: string,
  statusFilter: PaidLeadStatus | "all"
) {
  const [data, setData] = useState<PaidLeadsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchPaidLeadsOverviewApi({
      campaignId: campaignId || undefined,
      status: statusFilter,
    });
    if (res.ok) {
      setData(res.data);
    } else {
      setErrorMsg(res.message);
    }
    setLoading(false);
  }, [campaignId, statusFilter]);

  useEffect(() => {
    let active = true;
    fetchPaidLeadsOverviewApi({
      campaignId: campaignId || undefined,
      status: statusFilter,
    })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setData(res.data);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [campaignId, statusFilter]);

  return { data, loading, errorMsg, reload };
}

