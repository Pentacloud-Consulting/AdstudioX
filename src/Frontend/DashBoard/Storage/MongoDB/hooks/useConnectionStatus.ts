"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchConnectorStatus } from "../services/mongodb.api";
import type { ConnectorPublicMetadata, ConnectorStatus } from "../types/mongodb.types";

export function useConnectionStatus() {
  const [connector, setConnector] = useState<ConnectorPublicMetadata | null>(null);
  const [savedUri, setSavedUri] = useState<string | null>(null);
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
      const res = await fetchConnectorStatus(forceRefresh);
      setConnector(res.connector);
      setSavedUri(res.savedUri ?? null);
      return res.connector;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load connector status.";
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
    savedUri,
    setSavedUri,
    status,
    loading,
    refreshing,
    error,
    refreshStatus: () => loadStatus(true),
    reloadStatus: () => loadStatus(false),
  };
}
