"use client";

import { useCallback, useEffect, useState } from "react";
import {
  disconnectDriveConnector,
  fetchDriveAuditLogs,
  fetchDriveFolders,
  fetchDrivePaths,
  fetchGoogleAuthUrl,
  testDriveConnection,
  updateDrivePaths,
  updateDriveRootFolder,
} from "../services/drive.api";
import type {
  DriveAuditLogEntry,
  DriveCheckItem,
  DriveFolderErrors,
  DriveFolderMode,
  DriveFolderSummary,
  DrivePathMapping,
  DrivePathMappingErrors,
  DriveWritePipeline,
  DriveWritePipelineErrors,
  ToastNotification,
} from "../types/drive.types";
import {
  driveFolderSettingsSchema,
  drivePathMappingSchema,
  driveWritePipelineSchema,
} from "../validation/drive.schema";
import { useConnectionStatus } from "./useConnectionStatus";

const DEFAULT_PATH_MAPPING: DrivePathMapping = {
  draftsFolder: "drafts",
  sentimentFolder: "sentiment",
  reportsFolder: "reports",
  datePartitioning: true,
};

const DEFAULT_WRITE_PIPELINE: DriveWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
};

const OAUTH_ERROR_LABELS: Record<string, string> = {
  OAUTH_DENIED: "Google Drive authorization was cancelled.",
  OAUTH_STATE_INVALID: "OAuth session expired or invalid. Please click Connect with Google again.",
  NO_REFRESH_TOKEN:
    "Google did not issue a refresh token. Revoke existing access at myaccount.google.com/permissions and reconnect.",
  SCOPE_MISSING: "Required Google Drive scope (drive.file) was not granted.",
};

export function useDriveConnector() {
  const {
    connector,
    setConnector,
    status,
    loading: statusLoading,
    refreshing: statusRefreshing,
    error: statusError,
    refreshStatus,
    reloadStatus,
  } = useConnectionStatus();

  const [connectingOAuth, setConnectingOAuth] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [lastTestChecks, setLastTestChecks] = useState<DriveCheckItem[] | null>(
    null
  );
  const [lastTestLatency, setLastTestLatency] = useState<number | null>(null);

  // Folder settings
  const [folderMode, setFolderMode] = useState<DriveFolderMode>("auto_create");
  const [folderName, setFolderName] = useState("adstudioX");
  const [folderId, setFolderId] = useState("");
  const [availableFolders, setAvailableFolders] = useState<DriveFolderSummary[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [folderErrors, setFolderErrors] = useState<DriveFolderErrors>({});

  // Path mapping & write pipeline
  const [pathMapping, setPathMapping] =
    useState<DrivePathMapping>(DEFAULT_PATH_MAPPING);
  const [pathErrors, setPathErrors] = useState<DrivePathMappingErrors>({});
  const [savingPaths, setSavingPaths] = useState(false);

  const [writePipeline, setWritePipeline] =
    useState<DriveWritePipeline>(DEFAULT_WRITE_PIPELINE);
  const [pipelineErrors, setPipelineErrors] = useState<DriveWritePipelineErrors>({});
  const [savingPipeline, setSavingPipeline] = useState(false);

  // Audit trail
  const [logs, setLogs] = useState<DriveAuditLogEntry[]>([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const pushToast = useCallback((toast: Omit<ToastNotification, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadLogs = useCallback(async (page: number = 1) => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await fetchDriveAuditLogs(page, 6);
      setLogs(res.logs);
      setLogsPage(res.page);
      setLogsTotalPages(res.totalPages);
      setLogsTotal(res.total);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : "Failed to load Drive audit logs."
      );
    } finally {
      setLogsLoading(false);
    }
  }, []);

  const loadVisibleFolders = useCallback(async () => {
    setFoldersLoading(true);
    try {
      const res = await fetchDriveFolders();
      setAvailableFolders(res.folders);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Folder List Failed",
        message:
          err instanceof Error
            ? err.message
            : "Unable to list Drive folders.",
      });
    } finally {
      setFoldersLoading(false);
    }
  }, [pushToast]);

  // Handle ?status=success or ?error=... callback query params and clean the URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cbStatus = params.get("status");
    const cbError = params.get("error");

    if (cbStatus === "success") {
      pushToast({
        type: "success",
        title: "Google Drive Connected",
        message:
          "Authorized with drive.file scope and saved encrypted refresh token.",
      });
      void reloadStatus();
      void loadLogs(1);
    } else if (cbError) {
      pushToast({
        type: "error",
        title: "Google OAuth Failed",
        message:
          OAUTH_ERROR_LABELS[cbError] ||
          "Could not complete Google Drive authorization.",
      });
      void loadLogs(1);
    }

    if (cbStatus || cbError || params.has("tab")) {
      window.history.replaceState({}, "", "/dashboard");
    }
  }, [loadLogs, pushToast, reloadStatus]);

  useEffect(() => {
    if (connector) {
      setFolderMode(connector.rootFolderMode);
      setFolderName(connector.rootFolderName || "adstudioX");
      setFolderId(connector.rootFolderId || "");
      setPathMapping(connector.pathMapping);
      setWritePipeline(connector.writePipeline);
    } else {
      fetchDrivePaths()
        .then((res) => {
          setPathMapping(res.pathMapping);
          setWritePipeline(res.writePipeline);
        })
        .catch(() => {});
    }
  }, [connector]);

  useEffect(() => {
    void loadLogs(1);
  }, [loadLogs]);

  const handleConnectGoogle = async () => {
    setConnectingOAuth(true);
    try {
      const { url } = await fetchGoogleAuthUrl();
      window.location.assign(url);
    } catch (err) {
      setConnectingOAuth(false);
      pushToast({
        type: "error",
        title: "OAuth Initialization Failed",
        message:
          err instanceof Error
            ? err.message
            : "Check GOOGLE_OAUTH_CLIENT_ID / SECRET configuration.",
      });
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const res = await testDriveConnection();
      setLastTestChecks(res.checks);
      setLastTestLatency(res.latencyMs);
      pushToast({
        type: "success",
        title: "Google Drive Verified",
        message: `Account, root folder & file upload passed in ${res.latencyMs} ms.`,
      });
      await reloadStatus();
      await loadLogs(1);
    } catch (err) {
      setLastTestChecks(null);
      setLastTestLatency(null);
      pushToast({
        type: "error",
        title: "Drive Verification Failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not verify Google Drive connection.",
      });
      await reloadStatus();
      await loadLogs(1);
    } finally {
      setTesting(false);
    }
  };

  const handleSaveRootFolder = async () => {
    const raw =
      folderMode === "auto_create"
        ? { mode: "auto_create" as const, folderName }
        : { mode: "existing" as const, folderId };

    const parsed = driveFolderSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      const nextErrors: DriveFolderErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof DriveFolderErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFolderErrors(nextErrors);
      return;
    }

    setFolderErrors({});
    setSavingFolder(true);
    try {
      const res = await updateDriveRootFolder(parsed.data);
      setConnector(res.connector);
      setFolderName(res.connector.rootFolderName);
      setFolderId(res.connector.rootFolderId || "");
      pushToast({
        type: "success",
        title: "Root Folder Updated",
        message: `Files will now write inside "${res.connector.rootFolderName}".`,
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Folder Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Unable to update Google Drive root folder.",
      });
    } finally {
      setSavingFolder(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await disconnectDriveConnector();
      setConnector(null);
      setAvailableFolders([]);
      setLastTestChecks(null);
      setLastTestLatency(null);
      setFolderMode("auto_create");
      setFolderName("adstudioX");
      setFolderId("");
      setPathMapping(DEFAULT_PATH_MAPPING);
      setWritePipeline(DEFAULT_WRITE_PIPELINE);
      setDisconnectModalOpen(false);
      pushToast({
        type: "info",
        title: "Google Drive Disconnected",
        message: res.revokedAtGoogle
          ? "Token revoked at Google and removed from encrypted vault."
          : "Removed locally. You can also confirm revocation at myaccount.google.com/permissions.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Disconnect Failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not disconnect Google Drive.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSavePathMapping = async () => {
    const parsed = drivePathMappingSchema.safeParse(pathMapping);
    if (!parsed.success) {
      const nextErrors: DrivePathMappingErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof DrivePathMappingErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPathErrors(nextErrors);
      return;
    }

    setPathErrors({});
    setSavingPaths(true);
    try {
      const res = await updateDrivePaths({ pathMapping: parsed.data });
      setPathMapping(res.pathMapping);
      pushToast({
        type: "success",
        title: "Drive Subfolders Saved",
        message: "Subfolder mapping and date partitioning updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect Google Drive before updating subfolder paths.",
      });
    } finally {
      setSavingPaths(false);
    }
  };

  const handleSaveWritePipeline = async () => {
    const parsed = driveWritePipelineSchema.safeParse(writePipeline);
    if (!parsed.success) {
      const nextErrors: DriveWritePipelineErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof DriveWritePipelineErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPipelineErrors(nextErrors);
      return;
    }

    setPipelineErrors({});
    setSavingPipeline(true);
    try {
      const res = await updateDrivePaths({ writePipeline: parsed.data });
      setWritePipeline(res.writePipeline);
      pushToast({
        type: "success",
        title: "Write Pipeline Saved",
        message: "Drive file format, batch size, and retry settings updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect Google Drive before updating write settings.",
      });
    } finally {
      setSavingPipeline(false);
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

    connectingOAuth,
    handleConnectGoogle,

    testing,
    disconnecting,
    lastTestLatency,
    lastTestChecks: lastTestChecks ?? connector?.lastChecks ?? null,
    handleTestConnection,

    disconnectModalOpen,
    setDisconnectModalOpen,
    handleConfirmDisconnect,

    folderMode,
    setFolderMode,
    folderName,
    setFolderName: (val: string) => {
      setFolderName(val);
      if (folderErrors.folderName) {
        setFolderErrors((p) => ({ ...p, folderName: undefined }));
      }
    },
    folderId,
    setFolderId: (val: string) => {
      setFolderId(val);
      if (folderErrors.folderId) {
        setFolderErrors((p) => ({ ...p, folderId: undefined }));
      }
    },
    availableFolders,
    foldersLoading,
    savingFolder,
    folderErrors,
    loadVisibleFolders,
    handleSaveRootFolder,

    pathMapping,
    setPathMapping,
    pathErrors,
    savingPaths,
    handleSavePathMapping,

    writePipeline,
    setWritePipeline,
    pipelineErrors,
    savingPipeline,
    handleSaveWritePipeline,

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
