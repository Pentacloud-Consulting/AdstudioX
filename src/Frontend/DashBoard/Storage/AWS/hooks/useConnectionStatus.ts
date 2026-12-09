"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAwsStatus } from "../services/aws.api";
import type {
  AwsConnectorPublicMetadata,
  AwsSetupContext,
  ConnectorStatus,
} from "../types/aws.types";

export function useConnectionStatus() {
  const [connector, setConnector] = useState<AwsConnectorPublicMetadata | null>(
    null
  );
  const [setupContext, setSetupContext] = useState<AwsSetupContext>({
    platformAccountId: "123456789012",
    externalId: "",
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
      const res = await fetchAwsStatus(forceRefresh);
      setConnector(res.connector);
      setSetupContext(res.setupContext);
      return res.connector;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load AWS S3 connector status.";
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
