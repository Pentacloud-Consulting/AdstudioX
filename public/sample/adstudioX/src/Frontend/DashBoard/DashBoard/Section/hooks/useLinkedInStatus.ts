"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  LinkedInAdAccountSummary,
  LinkedInPageSummary,
  LinkedInStatusState,
} from "../types";

interface LinkedInStatusApiResponse {
  ok?: boolean;
  connected?: boolean;
  adAccountCount?: number;
  adAccounts?: LinkedInAdAccountSummary[];
  storageConnected?: boolean;
  storageProvider?: string | null;
  community?: {
    connected?: boolean;
    pageCount?: number;
    pages?: LinkedInPageSummary[];
  };
}

export function useLinkedInStatus(enabled: boolean) {
  const [linkedInState, setLinkedInState] = useState<LinkedInStatusState>({
    connected: false,
    adsConnected: false,
    communityConnected: false,
    adAccounts: [],
    pages: [],
    storageConnected: false,
    storageProvider: null,
  });
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    if (!enabled) return;
    setLoading(true);
    fetch("/api/integrations/linkedin/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LinkedInStatusApiResponse | null) => {
        if (!data) return;
        const adAccounts = Array.isArray(data.adAccounts) ? data.adAccounts : [];
        const pages = Array.isArray(data.community?.pages)
          ? data.community.pages
          : [];
        const adsConnected = Boolean(data.connected && adAccounts.length > 0);
        const communityConnected = Boolean(
          data.community?.connected && pages.length > 0
        );
        // Only mark LinkedIn connected when at least one real account or page exists
        setLinkedInState({
          connected: adsConnected || communityConnected,
          adsConnected,
          communityConnected,
          adAccounts,
          pages,
          storageConnected: Boolean(data.storageConnected),
          storageProvider: data.storageProvider ?? null,
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { linkedInState, loading, refresh };
}

