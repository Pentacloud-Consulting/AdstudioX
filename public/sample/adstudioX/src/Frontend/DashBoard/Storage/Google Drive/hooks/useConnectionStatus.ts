"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchDriveStatus } from "../services/drive.api";
import type {
  DriveConnectorPublicMetadata,
  DriveConnectorStatus,
} from "../types/drive.types";

export function useConnectionStatus() {
  const [connector, setConnector] =
    useState<DriveConnectorPublicMetadata | null>(null);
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
      const res = await fetchDriveStatus(forceRefresh);
      setConnector(res.connector);
      return res.connector;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Failed to load Google Drive connector status.";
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

  const status: DriveConnectorStatus = connector?.status ?? "disconnected";

  return {
    connector,
    setConnector,
    status,
    loading,
    refreshing,
    error,
    refreshStatus: () => loadStatus(true),
    reloadStatus: () => loadStatus(false),
  };
}
