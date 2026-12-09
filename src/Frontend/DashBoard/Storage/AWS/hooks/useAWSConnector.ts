"use client";

import { useCallback, useEffect, useState } from "react";
import {
  connectAwsConnector,
  disconnectAwsConnector,
  fetchAwsAuditLogs,
  fetchAwsPaths,
  testAwsConnection,
  updateAwsPaths,
  type AwsCredentialPayload,
} from "../services/aws.api";
import type {
  AwsAuditLogEntry,
  AwsAuthMethod,
  AwsConnectionFormErrors,
  AwsPathMapping,
  AwsPathMappingErrors,
  AwsStorageType,
  AwsWritePipeline,
  AwsWritePipelineErrors,
  PermissionCheckResult,
  ToastNotification,
} from "../types/aws.types";
import {
  awsConnectionFormSchema,
  awsPathMappingSchema,
  awsWritePipelineSchema,
} from "../validation/aws.schema";
import { useConnectionStatus } from "./useConnectionStatus";

const DEFAULT_PATH_MAPPING: AwsPathMapping = {
  basePrefix: "adstudiox/",
  draftsPrefix: "drafts/",
  sentimentPrefix: "sentiment/",
  reportsPrefix: "reports/",
};

const DEFAULT_WRITE_PIPELINE: AwsWritePipeline = {
  writeDrafts: true,
  writeSentiment: true,
  writeReports: true,
  fileFormat: "json",
  batchSize: 50,
  retryCount: 3,
  sseMode: "AES256",
  kmsKeyArn: "",
};

export function useAWSConnector() {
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

  // Form state (secrets are NEVER returned from server after saving)
  const [storageType, setStorageType] = useState<AwsStorageType>("s3");
  const [authMethod, setAuthMethod] = useState<AwsAuthMethod>("iam_role");
  const [bucketName, setBucketName] = useState("");
  const [tableName, setTableName] = useState("adstudiox_byos_records");
  const [region, setRegion] = useState("us-east-1");
  const [basePrefix, setBasePrefix] = useState("adstudiox/");
  const [roleArn, setRoleArn] = useState("");
  const [accessKeyId, setAccessKeyId] = useState("");
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [formErrors, setFormErrors] = useState<AwsConnectionFormErrors>({});

  // Test-before-save state
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [verifiedSnapshot, setVerifiedSnapshot] = useState<{
    fingerprint: string;
    latencyMs: number;
    permissions: PermissionCheckResult;
  } | null>(null);

  // Path mapping + Write pipeline state
  const [pathMapping, setPathMapping] =
    useState<AwsPathMapping>(DEFAULT_PATH_MAPPING);
  const [pathErrors, setPathErrors] = useState<AwsPathMappingErrors>({});
  const [savingPaths, setSavingPaths] = useState(false);

  const [writePipeline, setWritePipeline] =
    useState<AwsWritePipeline>(DEFAULT_WRITE_PIPELINE);
  const [pipelineErrors, setPipelineErrors] = useState<AwsWritePipelineErrors>({});
  const [savingPipeline, setSavingPipeline] = useState(false);

  // Audit logs state
  const [logs, setLogs] = useState<AwsAuditLogEntry[]>([]);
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
      const res = await fetchAwsAuditLogs(page, 6);
      setLogs(res.logs);
      setLogsPage(res.page);
      setLogsTotalPages(res.totalPages);
      setLogsTotal(res.total);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : "Failed to load AWS audit logs."
      );
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (connector) {
      setRegion((prev) => prev || connector.region);
      setAuthMethod(connector.authMethod);
      setBasePrefix(connector.pathMapping.basePrefix);
      setPathMapping(connector.pathMapping);
      setWritePipeline(connector.writePipeline);
    } else {
      fetchAwsPaths()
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
      storageType,
      authMethod,
      bucketName: bucketName.trim(),
      tableName: tableName.trim(),
      region,
      basePrefix: basePrefix.trim(),
      roleArn: roleArn.trim(),
      accessKeyId: accessKeyId.trim(),
      secretAccessKey: secretAccessKey.trim(),
    });

  const invalidateTest = () => setVerifiedSnapshot(null);

  const handleStorageTypeChange = (next: AwsStorageType) => {
    setStorageType(next);
    setFormErrors({});
    invalidateTest();
  };

  const handleAuthMethodChange = (next: AwsAuthMethod) => {
    setAuthMethod(next);
    setFormErrors({});
    invalidateTest();
  };

  const buildPayload = (): AwsCredentialPayload | null => {
    const raw =
      authMethod === "iam_role"
        ? {
            storageType,
            authMethod: "iam_role" as const,
            bucketName:
              storageType === "dynamodb"
                ? bucketName.trim() || "adstudiox-dynamodb"
                : bucketName,
            tableName: storageType === "dynamodb" ? tableName : undefined,
            region,
            basePrefix,
            roleArn,
          }
        : {
            storageType,
            authMethod: "access_keys" as const,
            bucketName:
              storageType === "dynamodb"
                ? bucketName.trim() || "adstudiox-dynamodb"
                : bucketName,
            tableName: storageType === "dynamodb" ? tableName : undefined,
            region,
            basePrefix,
            accessKeyId,
            secretAccessKey,
          };

    const parsed = awsConnectionFormSchema.safeParse(raw);
    if (!parsed.success) {
      const nextErrors: AwsConnectionFormErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AwsConnectionFormErrors | undefined;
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
    bucketName.trim().length > 0 ||
    roleArn.trim().length > 0 ||
    accessKeyId.trim().length > 0 ||
    secretAccessKey.trim().length > 0;

  const handleTestConnection = async () => {
    if (!hasEnteredCredentials && connector) {
      setTesting(true);
      try {
        const res = await testAwsConnection({ useSaved: true });
        setVerifiedSnapshot({
          fingerprint: "SAVED",
          latencyMs: res.latencyMs,
          permissions: res.permissions,
        });
        pushToast({
          type: "success",
          title: "S3 Permissions Verified",
          message: `Bucket ${res.maskedBucket} passed HeadBucket, PutObject & DeleteObject in ${res.latencyMs} ms.`,
        });
        await reloadStatus();
        await loadLogs(1);
      } catch (err) {
        setVerifiedSnapshot(null);
        pushToast({
          type: "error",
          title: "S3 Verification Failed",
          message:
            err instanceof Error ? err.message : "Could not verify saved S3 connector.",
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
      const res = await testAwsConnection(payload);
      setVerifiedSnapshot({
        fingerprint: computeFingerprint(),
        latencyMs: res.latencyMs,
        permissions: res.permissions,
      });
      pushToast({
        type: "success",
        title: "S3 Permissions Verified",
        message: `Bucket ${res.maskedBucket} passed all checks in ${res.latencyMs} ms.`,
      });
      await loadLogs(1);
    } catch (err) {
      setVerifiedSnapshot(null);
      pushToast({
        type: "error",
        title: "S3 Verification Failed",
        message:
          err instanceof Error ? err.message : "Failed to verify S3 bucket permissions.",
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
        message: "Verify bucket permissions with Verify Connection before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await connectAwsConnector(payload);
      setConnector(res.connector);
      // Immediately wipe raw secrets from client React state
      setBucketName("");
      setRoleArn("");
      setAccessKeyId("");
      setSecretAccessKey("");
      setShowSecretKey(false);
      setVerifiedSnapshot(null);

      pushToast({
        type: "success",
        title: "Encrypted AWS Connector Saved",
        message: `Stored ${res.connector.maskedBucket} (${res.connector.region}) via AES-256-GCM.`,
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Save Failed",
        message:
          err instanceof Error
            ? err.message
            : "Unable to save encrypted AWS connector.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      await disconnectAwsConnector();
      setConnector(null);
      setBucketName("");
      setRoleArn("");
      setAccessKeyId("");
      setSecretAccessKey("");
      setBasePrefix("adstudiox/");
      setVerifiedSnapshot(null);
      setPathMapping(DEFAULT_PATH_MAPPING);
      setWritePipeline(DEFAULT_WRITE_PIPELINE);
      setDisconnectModalOpen(false);
      pushToast({
        type: "info",
        title: "AWS Connector Disconnected",
        message: "Encrypted credentials deleted and cached S3 clients evicted.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Disconnect Failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not disconnect AWS connector.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSavePathMapping = async () => {
    const parsed = awsPathMappingSchema.safeParse(pathMapping);
    if (!parsed.success) {
      const nextErrors: AwsPathMappingErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AwsPathMappingErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPathErrors(nextErrors);
      return;
    }

    setPathErrors({});
    setSavingPaths(true);
    try {
      const res = await updateAwsPaths({ pathMapping: parsed.data });
      setPathMapping(res.pathMapping);
      setBasePrefix(res.pathMapping.basePrefix);
      pushToast({
        type: "success",
        title: "S3 Path Mapping Saved",
        message: "Folder prefixes updated cleanly.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect an S3 bucket before saving path mappings.",
      });
    } finally {
      setSavingPaths(false);
    }
  };

  const handleSaveWritePipeline = async () => {
    const parsed = awsWritePipelineSchema.safeParse(writePipeline);
    if (!parsed.success) {
      const nextErrors: AwsWritePipelineErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AwsWritePipelineErrors | undefined;
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setPipelineErrors(nextErrors);
      return;
    }

    setPipelineErrors({});
    setSavingPipeline(true);
    try {
      const res = await updateAwsPaths({ writePipeline: parsed.data });
      setWritePipeline(res.writePipeline);
      pushToast({
        type: "success",
        title: "Write Pipeline Saved",
        message: "S3 format, batch, retry, and SSE settings updated.",
      });
      await loadLogs(1);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Update Failed",
        message:
          err instanceof Error
            ? err.message
            : "Connect an S3 bucket before updating write pipeline.",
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

    authMethod,
    storageType,
    bucketName,
    tableName,
    region,
    basePrefix,
    roleArn,
    accessKeyId,
    secretAccessKey,
    showSecretKey,
    formErrors,
    handleStorageTypeChange,
    handleAuthMethodChange,
    setTableName: (val: string) => {
      setTableName(val);
      invalidateTest();
      if (formErrors.tableName) {
        setFormErrors((p) => ({ ...p, tableName: undefined }));
      }
    },
    setBucketName: (val: string) => {
      setBucketName(val);
      invalidateTest();
      if (formErrors.bucketName) {
        setFormErrors((p) => ({ ...p, bucketName: undefined }));
      }
    },
    setRegion: (val: string) => {
      setRegion(val);
      invalidateTest();
      if (formErrors.region) {
        setFormErrors((p) => ({ ...p, region: undefined }));
      }
    },
    setBasePrefix: (val: string) => {
      setBasePrefix(val);
      invalidateTest();
      if (formErrors.basePrefix) {
        setFormErrors((p) => ({ ...p, basePrefix: undefined }));
      }
    },
    setRoleArn: (val: string) => {
      setRoleArn(val);
      invalidateTest();
      if (formErrors.roleArn) {
        setFormErrors((p) => ({ ...p, roleArn: undefined }));
      }
    },
    setAccessKeyId: (val: string) => {
      setAccessKeyId(val);
      invalidateTest();
      if (formErrors.accessKeyId) {
        setFormErrors((p) => ({ ...p, accessKeyId: undefined }));
      }
    },
    setSecretAccessKey: (val: string) => {
      setSecretAccessKey(val);
      invalidateTest();
      if (formErrors.secretAccessKey) {
        setFormErrors((p) => ({ ...p, secretAccessKey: undefined }));
      }
    },
    setShowSecretKey,

    testing,
    saving,
    disconnecting,
    canSave,
    verifiedLatencyMs: verifiedSnapshot?.latencyMs ?? null,
    verifiedPermissions:
      verifiedSnapshot?.permissions ?? connector?.lastPermissions ?? null,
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
