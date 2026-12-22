"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchGcpStatus } from "../services/gcp.api";
import type {
  ConnectorStatus,
  GcpConnectorPublicMetadata,
  GcpSetupContext,
} from "../types/gcp.types";

export function useConnectionStatus() {
  const [connector, setConnector] = useState<GcpConnectorPublicMetadata | null>(
    null
  );
  const [setupContext, setSetupContext] = useState<GcpSetupContext>({
    platformServiceAccountEmail:
      "adstudiox-byos@adstudiox-platform.iam.gserviceaccount.com",
    verificationToken: "",
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async (forceRefresh: boolean = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await fetchGcpStatus(forceRefresh);
      setConnector(res.connector);
      setSetupContext(res.setupContext);
      return res.connector;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load GCP connector status.";
      setError(message);
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const status: ConnectorStatus = connector?.status ?? "disconnected";

  return {
    connector,
    setConnector,
    setupContext,
    status,
    loading,
    refreshing,
    error,
    refreshStatus: () => loadStatus(true),
    reloadStatus: () => loadStatus(false),
  };
}
