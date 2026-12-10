"use client";

import { useCallback, useEffect, useState } from "react";
import {
  connectMongoConnector,
  disconnectMongoConnector,
  fetchAuditLogs,
  fetchCollectionSettings,
  testMongoConnection,
  updateCollectionSettings,
} from "../services/mongodb.api";
import type {
  AuditLogEntry,
  CollectionMapping,
  CollectionMappingErrors,
  ConnectionFormErrors,
  ToastNotification,
  WriteSettings,
  WriteSettingsErrors,
} from "../types/mongodb.types";
import {
  collectionMappingSchema,
  connectionFormSchema,
  databaseNameSchema,
  writeSettingsSchema,
} from "../validation/mongodb.schema";
import { useConnectionStatus } from "./useConnectionStatus";

const DEFAULT_MAPPING: CollectionMapping = {
  postDrafts: "post_drafts",
  sentimentScores: "sentiment_scores",
  reports: "reports",
};

const DEFAULT_WRITE_SETTINGS: WriteSettings = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  batchSize: 50,
  retryCount: 3,
};

export function useMongoConnector() {
  const {
    connector,
    setConnector,
    savedUri,
    setSavedUri,
    status,
    loading: statusLoading,
    refreshing: statusRefreshing,
    error: statusError,
    refreshStatus,
    reloadStatus,
  } = useConnectionStatus();

  // Connection form state
  const [uri, setUri] = useState("");
  const [dbName, setDbName] = useState("");
  const [showUri, setShowUri] = useState(false);
  const [formErrors, setFormErrors] = useState<ConnectionFormErrors>({});

  // Test-before-save state
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [testPassedFor, setTestPassedFor] = useState<{
    uri: string;
    dbName: string;
    latencyMs: number;
  } | null>(null);

  // Collections & write settings
  const [collectionMapping, setCollectionMapping] =
    useState<CollectionMapping>(DEFAULT_MAPPING);
  const [mappingErrors, setMappingErrors] = useState<CollectionMappingErrors>({});
  const [savingMapping, setSavingMapping] = useState(false);

  const [writeSettings, setWriteSettings] =
    useState<WriteSettings>(DEFAULT_WRITE_SETTINGS);
  const [writeErrors, setWriteErrors] = useState<WriteSettingsErrors>({});
  const [savingSettings, setSavingSettings] = useState(false);

  // Activity log pagination
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const pushToast = useCallback(
    (toast: Omit<ToastNotification, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadLogs = useCallback(async (page: number = 1) => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await fetchAuditLogs(page, 6);
      setLogs(res.logs);
      setLogsPage(res.page);
      setLogsTotalPages(res.totalPages);
      setLogsTotal(res.total);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : "Failed to load activity logs.");
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Sync collectionMapping and writeSettings when connector metadata loads
  useEffect(() => {
    let active = true;
    if (connector) {
      Promise.resolve().then(() => {
        if (!active) return;
        setCollectionMapping(connector.collectionMapping);
        setWriteSettings(connector.writeSettings);
      });
    } else {
      fetchCollectionSettings()
        .then((res) => {
          if (!active) return;
          setCollectionMapping(res.collectionMapping);
          setWriteSettings(res.writeSettings);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [connector]);

  useEffect(() => {
    void loadLogs(1);
  }, [loadLogs]);

  const handleUriChange = (value: string) => {
    if (connector) return;
    setUri(value);
    setTestPassedFor(null);
    if (formErrors.uri) {
      setFormErrors((prev) => ({ ...prev, uri: undefined }));
    }
  };

  const handleDbNameChange = (value: string) => {
    if (connector) return;
    setDbName(value);
    setTestPassedFor(null);
    if (formErrors.dbName) {
      setFormErrors((prev) => ({ ...prev, dbName: undefined }));
    }
  };

  const handleTestConnection = async () => {
    const isAlreadyConfigured = Boolean(connector);
    const hasEnteredUri = !isAlreadyConfigured && uri.trim().length > 0;

    if (hasEnteredUri) {
      const parsed = connectionFormSchema.safeParse({ uri, dbName });
      if (!parsed.success) {
        const nextErrors: ConnectionFormErrors = {};
        for (const issue of parsed.error.issues) {
          const field = issue.path[0];
          if (field === "uri" && !nextErrors.uri) nextErrors.uri = issue.message;
          if (field === "dbName" && !nextErrors.dbName) {
            nextErrors.dbName = issue.message;
          }
        }
        setFormErrors(nextErrors);
        return;
      }
    } else if (connector) {
      const parsedDb = databaseNameSchema.safeParse(dbName || connector.dbName);
      if (!parsedDb.success) {
        setFormErrors({
          dbName: parsedDb.error.issues[0]?.message ?? "Invalid database name.",
        });
        return;
      }
    } else {
      setFormErrors({ uri: "Connection URI is required." });
      return;
    }

    setFormErrors({});
    setTesting(true);

    try {
      const res = await testMongoConnection({
        uri: hasEnteredUri ? uri.trim() : undefined,
        dbName: (connector?.dbName || dbName || "").trim(),
      });

      if (hasEnteredUri) {
        setTestPassedFor({
          uri: uri.trim(),
          dbName: dbName.trim(),
          latencyMs: res.latencyMs,
        });
      }

      pushToast({
        type: "success",
        title: "Connection Verified",
        message: `Cluster ${res.maskedHost} responded in ${res.latencyMs} ms.`,
      });

      if (isAlreadyConfigured) {
        await reloadStatus();
      }
      await loadLogs(1);
    } catch (err) {
      setTestPassedFor(null);
      const message =
        err instanceof Error ? err.message : "Failed to connect to cluster.";
      pushToast({
        type: "error",
        title: "Connection Check Failed",
        message,
      });
      if (isAlreadyConfigured) {
        await reloadStatus();
      }
      await loadLogs(1);
    } finally {
      setTesting(false);
    }
  };

  const canSave =
    !connector &&
    Boolean(testPassedFor) &&
    uri.trim().length > 0 &&
    testPassedFor?.uri === uri.trim() &&
    testPassedFor?.dbName === dbName.trim();

  const handleSaveConnector = async () => {
    if (connector) return;
    const parsed = connectionFormSchema.safeParse({ uri, dbName });
    if (!parsed.success) {
      const nextErrors: ConnectionFormErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "uri" && !nextErrors.uri) nextErrors.uri = issue.message;
        if (field === "dbName" && !nextErrors.dbName) nextErrors.dbName = issue.message;
      }
      setFormErrors(nextErrors);
      return;
    }

    if (!canSave) {
      pushToast({
        type: "info",
        title: "Run Test First",
        message: "Verify the cluster with Verify Connection before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await connectMongoConnector({
        uri: parsed.data.uri,
        dbName: parsed.data.dbName,
        collectionMapping,
      });
      const persistedUri = res.savedUri ?? parsed.data.uri;
      setConnector(res.connector);
      setSavedUri(persistedUri);
      setUri(persistedUri);
      setDbName(res.connector.dbName);
      setTestPassedFor(null);

      pushToast({
        type: "success",
        title: "Encrypted Connector Saved",
        message: `Connected ${res.connector.maskedHost} using AES-256-GCM vault storage.`,
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save Failed",
        message:
          err instanceof Error ? err.message : "Unable to save encrypted connector.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectMongoConnector();
      setConnector(null);
      setSavedUri(null);
      setUri("");
      setDbName("");
      setShowUri(false);
      setTestPassedFor(null);
      setCollectionMapping(DEFAULT_MAPPING);
      setWriteSettings(DEFAULT_WRITE_SETTINGS);
      setDisconnectModalOpen(false);
      pushToast({
        type: "info",
        title: "Connector Disconnected",
        message: "Encrypted URI deleted and pooled client closed.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Disconnect Failed",
        message:
          err instanceof Error ? err.message : "Could not disconnect connector.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSaveCollectionMapping = async () => {
    const parsed = collectionMappingSchema.safeParse(collectionMapping);
    if (!parsed.success) {
      const nextErrors: CollectionMappingErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CollectionMappingErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setMappingErrors(nextErrors);
      return;
    }

    setMappingErrors({});
    setSavingMapping(true);
    try {
      const res = await updateCollectionSettings({
        collectionMapping: parsed.data,
      });
      setCollectionMapping(res.collectionMapping);
      pushToast({
        type: "success",
        title: "Collection Mapping Saved",
        message: "Target MongoDB collection names updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect a MongoDB cluster before saving collection mapping.",
      });
    } finally {
      setSavingMapping(false);
    }
  };

  const handleSaveWriteSettings = async () => {
    const parsed = writeSettingsSchema.safeParse(writeSettings);
    if (!parsed.success) {
      const nextErrors: WriteSettingsErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof WriteSettingsErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setWriteErrors(nextErrors);
      return;
    }

    setWriteErrors({});
    setSavingSettings(true);
    try {
      const res = await updateCollectionSettings({
        writeSettings: parsed.data,
      });
      setWriteSettings(res.writeSettings);
      pushToast({
        type: "success",
        title: "Write Settings Saved",
        message: "Direct BYOS streaming settings updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect a MongoDB cluster before saving write settings.",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return {
    connector,
    status,
    statusLoading,
    statusRefreshing,
    statusError,
    refreshStatus: async () => {
      await refreshStatus();
      await loadLogs(logsPage);
    },

    uri: connector ? (savedUri ?? uri) : uri,
    dbName: connector ? connector.dbName : dbName,
    showUri,
    formErrors,
    setShowUri,
    handleUriChange,
    handleDbNameChange,

    testing,
    saving,
    disconnecting,
    canSave,
    testLatencyMs: testPassedFor?.latencyMs ?? null,
    handleTestConnection,
    handleSaveConnector,

    disconnectModalOpen,
    setDisconnectModalOpen,
    handleConfirmDisconnect,

    collectionMapping,
    setCollectionMapping,
    mappingErrors,
    savingMapping,
    handleSaveCollectionMapping,

    writeSettings,
    setWriteSettings,
    writeErrors,
    savingSettings,
    handleSaveWriteSettings,

    logs,
    logsPage,
    logsTotalPages,
    logsTotal,
    logsLoading,
    logsError,
    loadLogs,

    toasts,
    dismissToast,
  };
}
