"use client";

import { useCallback, useEffect, useState } from "react";
import {
  connectGcpConnector,
  disconnectGcpConnector,
  fetchGcpAuditLogs,
  fetchGcpPaths,
  testGcpConnection,
  updateGcpPaths,
  type GcpCredentialPayload,
} from "../services/gcp.api";
import type {
  GcpAuditLogEntry,
  GcpAuthMethod,
  GcpConnectionFormErrors,
  GcpPathMapping,
  GcpPathMappingErrors,
  GcpStorageType,
  GcpVerificationCheck,
  GcpWritePipeline,
  GcpWritePipelineErrors,
  ToastNotification,
} from "../types/gcp.types";
import {
  gcpConnectionFormSchema,
  gcpPathMappingSchema,
  gcpWritePipelineSchema,
} from "../validation/gcp.schema";
import { useConnectionStatus } from "./useConnectionStatus";

const DEFAULT_PATH_MAPPING: GcpPathMapping = {
  basePrefix: "adstudiox/",
  draftsPrefix: "drafts/",
  sentimentPrefix: "sentiment/",
  reportsPrefix: "reports/",
};

const DEFAULT_WRITE_PIPELINE: GcpWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
  encryptionMode: "google_managed",
  kmsKeyName: "",
};

export function useGCPConnector() {
  const {
    connector,
    setConnector,
    setupContext,
    status,
    loading: statusLoading,
    refreshing: statusRefreshing,
    error: statusError,
    refreshStatus,
    reloadStatus,
  } = useConnectionStatus();

  const [storageType, setStorageType] = useState<GcpStorageType>("gcs");
  const [authMethod, setAuthMethod] = useState<GcpAuthMethod>("grant_access");
  const [projectId, setProjectId] = useState("");
  const [bucketName, setBucketName] = useState("");
  const [firestoreDatabaseId, setFirestoreDatabaseId] = useState("(default)");
  const [location, setLocation] = useState("US");
  const [basePrefix, setBasePrefix] = useState("adstudiox/");
  const [serviceAccountKeyJson, setServiceAccountKeyJson] = useState("");
  const [formErrors, setFormErrors] = useState<GcpConnectionFormErrors>({});

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [verifiedSnapshot, setVerifiedSnapshot] = useState<{
    fingerprint: string;
    latencyMs: number;
    checks: GcpVerificationCheck[];
  } | null>(null);

  const [pathMapping, setPathMapping] =
    useState<GcpPathMapping>(DEFAULT_PATH_MAPPING);
  const [pathErrors, setPathErrors] = useState<GcpPathMappingErrors>({});
  const [savingPaths, setSavingPaths] = useState(false);

  const [writePipeline, setWritePipeline] =
    useState<GcpWritePipeline>(DEFAULT_WRITE_PIPELINE);
  const [pipelineErrors, setPipelineErrors] = useState<GcpWritePipelineErrors>({});
  const [savingPipeline, setSavingPipeline] = useState(false);

  const [logs, setLogs] = useState<GcpAuditLogEntry[]>([]);
  const [logsPage, setLogsPage] = useState(1);
  const [logsTotalPages, setLogsTotalPages] = useState(1);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const pushToast = useCallback((toast: Omit<ToastNotification, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const loadLogs = useCallback(async (page: number = 1) => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await fetchGcpAuditLogs(page, 6);
      setLogs(res.logs);
      setLogsPage(res.page);
      setLogsTotalPages(res.totalPages);
      setLogsTotal(res.total);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : "Failed to load GCP audit logs."
      );
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connector) {
      setLocation((prev) => prev || connector.location);
      setAuthMethod(connector.authMethod);
      setBasePrefix(connector.pathMapping.basePrefix);
      setPathMapping(connector.pathMapping);
      setWritePipeline(connector.writePipeline);
    } else {
      fetchGcpPaths()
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

  const computeFingerprint = (): string =>
    JSON.stringify({
      authMethod,
      projectId: projectId.trim(),
      bucketName: bucketName.trim(),
      location,
      basePrefix: basePrefix.trim(),
      serviceAccountKeyJson: serviceAccountKeyJson.trim(),
    });

  const invalidateTest = () => setVerifiedSnapshot(null);

  const handleStorageTypeChange = (next: GcpStorageType) => {
    setStorageType(next);
    setFormErrors({});
    invalidateTest();
  };

  const handleAuthMethodChange = (next: GcpAuthMethod) => {
    setAuthMethod(next);
    setFormErrors({});
    invalidateTest();
  };

  const buildPayload = (): GcpCredentialPayload | null => {
    const raw =
      authMethod === "grant_access"
        ? {
            storageType,
            authMethod: "grant_access" as const,
            projectId,
            bucketName:
              storageType === "firestore"
                ? bucketName.trim() || "adstudiox-firestore"
                : bucketName,
            firestoreDatabaseId:
              storageType === "firestore" ? firestoreDatabaseId : undefined,
            location,
            basePrefix,
          }
        : {
            storageType,
            authMethod: "service_account_key" as const,
            projectId,
            bucketName:
              storageType === "firestore"
                ? bucketName.trim() || "adstudiox-firestore"
                : bucketName,
            firestoreDatabaseId:
              storageType === "firestore" ? firestoreDatabaseId : undefined,
            location,
            basePrefix,
            serviceAccountKeyJson,
          };

    const parsed = gcpConnectionFormSchema.safeParse(raw);
    if (!parsed.success) {
      const nextErrors: GcpConnectionFormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof GcpConnectionFormErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFormErrors(nextErrors);
      return null;
    }

    setFormErrors({});
    return parsed.data;
  };

  const hasEnteredCredentials =
    projectId.trim().length > 0 ||
    bucketName.trim().length > 0 ||
    serviceAccountKeyJson.trim().length > 0;

  const handleTestConnection = async () => {
    if (!hasEnteredCredentials && connector) {
      setTesting(true);
      try {
        const res = await testGcpConnection({ useSaved: true });
        setVerifiedSnapshot({
          fingerprint: "SAVED",
          latencyMs: res.latencyMs,
          checks: res.checks,
        });
        pushToast({
          type: "success",
          title: "GCS Checks Verified",
          message: `Bucket ${res.maskedBucket} passed all verification checks in ${res.latencyMs} ms.`,
        });
        await reloadStatus();
        await loadLogs(1);
      } catch (err) {
        setVerifiedSnapshot(null);
        pushToast({
          type: "error",
          title: "GCS Verification Failed",
          message:
            err instanceof Error
              ? err.message
              : "Could not verify saved GCS connector.",
        });
        await reloadStatus();
        await loadLogs(1);
      } finally {
        setTesting(false);
      }
      return;
    }

    const payload = buildPayload();
    if (!payload) return;

    setTesting(true);
    try {
      const res = await testGcpConnection(payload);
      setVerifiedSnapshot({
        fingerprint: computeFingerprint(),
        latencyMs: res.latencyMs,
        checks: res.checks,
      });
      pushToast({
        type: "success",
        title: "GCS Checks Verified",
        message: `Bucket ${res.maskedBucket} passed ownership & write checks in ${res.latencyMs} ms.`,
      });
      await loadLogs(1);
    } catch (err) {
      setVerifiedSnapshot(null);
      pushToast({
        type: "error",
        title: "GCS Verification Failed",
        message:
          err instanceof Error
            ? err.message
            : "Failed to verify Google Cloud Storage bucket.",
      });
      await loadLogs(1);
    } finally {
      setTesting(false);
    }
  };

  const canSave =
    Boolean(verifiedSnapshot) &&
    verifiedSnapshot?.fingerprint !== "SAVED" &&
    verifiedSnapshot?.fingerprint === computeFingerprint();

  const handleSaveConnector = async () => {
    const payload = buildPayload();
    if (!payload) return;

    if (!canSave) {
      pushToast({
        type: "info",
        title: "Run Test First",
        message: "Verify bucket permissions and label with Verify Connection before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await connectGcpConnector(payload);
      setConnector(res.connector);
      // Immediately clear sensitive inputs from client React state
      setProjectId("");
      setBucketName("");
      setServiceAccountKeyJson("");
      setVerifiedSnapshot(null);

      pushToast({
        type: "success",
        title: "Encrypted GCS Connector Saved",
        message: `Connected ${res.connector.maskedBucket} (${res.connector.location}) via vault storage.`,
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save Failed",
        message:
          err instanceof Error
            ? err.message
            : "Unable to save encrypted GCP connector.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectGcpConnector();
      setConnector(null);
      setProjectId("");
      setBucketName("");
      setServiceAccountKeyJson("");
      setBasePrefix("adstudiox/");
      setVerifiedSnapshot(null);
      setPathMapping(DEFAULT_PATH_MAPPING);
      setWritePipeline(DEFAULT_WRITE_PIPELINE);
      setDisconnectModalOpen(false);
      pushToast({
        type: "info",
        title: "GCP Connector Disconnected",
        message: "Stored credentials deleted and cached GCS clients evicted.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Disconnect Failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not disconnect GCP connector.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSavePathMapping = async () => {
    const parsed = gcpPathMappingSchema.safeParse(pathMapping);
    if (!parsed.success) {
      const nextErrors: GcpPathMappingErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof GcpPathMappingErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPathErrors(nextErrors);
      return;
    }

    setPathErrors({});
    setSavingPaths(true);
    try {
      const res = await updateGcpPaths({ pathMapping: parsed.data });
      setPathMapping(res.pathMapping);
      setBasePrefix(res.pathMapping.basePrefix);
      pushToast({
        type: "success",
        title: "GCS Path Mapping Saved",
        message: "Object folder prefixes updated cleanly.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect a GCS bucket before saving path mappings.",
      });
    } finally {
      setSavingPaths(false);
    }
  };

  const handleSaveWritePipeline = async () => {
    const parsed = gcpWritePipelineSchema.safeParse(writePipeline);
    if (!parsed.success) {
      const nextErrors: GcpWritePipelineErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof GcpWritePipelineErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPipelineErrors(nextErrors);
      return;
    }

    setPipelineErrors({});
    setSavingPipeline(true);
    try {
      const res = await updateGcpPaths({ writePipeline: parsed.data });
      setWritePipeline(res.writePipeline);
      pushToast({
        type: "success",
        title: "Write Pipeline Saved",
        message: "GCS format, batch, retry, and encryption settings updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect a GCS bucket before updating write pipeline.",
      });
    } finally {
      setSavingPipeline(false);
    }
  };

  return {
    connector,
    setupContext,
    status,
    statusLoading,
    statusRefreshing,
    statusError,
    refreshStatus: async () => {
      await refreshStatus();
      await loadLogs(logsPage);
    },

    storageType,
    authMethod,
    projectId,
    bucketName,
    firestoreDatabaseId,
    location,
    basePrefix,
    serviceAccountKeyJson,
    formErrors,
    handleStorageTypeChange,
    handleAuthMethodChange,
    setFirestoreDatabaseId: (val: string) => {
      setFirestoreDatabaseId(val);
      invalidateTest();
    },
    setProjectId: (val: string) => {
      setProjectId(val);
      invalidateTest();
      if (formErrors.projectId) {
        setFormErrors((p) => ({ ...p, projectId: undefined }));
      }
    },
    setBucketName: (val: string) => {
      setBucketName(val);
      invalidateTest();
      if (formErrors.bucketName) {
        setFormErrors((p) => ({ ...p, bucketName: undefined }));
      }
    },
    setLocation: (val: string) => {
      setLocation(val);
      invalidateTest();
      if (formErrors.location) {
        setFormErrors((p) => ({ ...p, location: undefined }));
      }
    },
    setBasePrefix: (val: string) => {
      setBasePrefix(val);
      invalidateTest();
      if (formErrors.basePrefix) {
        setFormErrors((p) => ({ ...p, basePrefix: undefined }));
      }
    },
    setServiceAccountKeyJson: (val: string) => {
      setServiceAccountKeyJson(val);
      invalidateTest();
      if (formErrors.serviceAccountKeyJson) {
        setFormErrors((p) => ({ ...p, serviceAccountKeyJson: undefined }));
      }
    },

    testing,
    saving,
    disconnecting,
    canSave,
    verifiedLatencyMs: verifiedSnapshot?.latencyMs ?? null,
    verifiedChecks: verifiedSnapshot?.checks ?? connector?.lastChecks ?? null,
    handleTestConnection,
    handleSaveConnector,

    disconnectModalOpen,
    setDisconnectModalOpen,
    handleConfirmDisconnect,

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
