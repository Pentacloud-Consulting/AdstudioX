"use client";

import React from "react";
import FontStyle from "@/Frontend/Components/Font Style";
import { ArrowLeft, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useAWSConnector } from "./hooks/useAWSConnector";
import AuditTrail from "./sections/AuditTrail";
import AuthMethodSelector from "./sections/AuthMethodSelector";
import ConnectionActions from "./sections/ConnectionActions";
import ConnectionForm from "./sections/ConnectionForm";
import ConnectorHeader from "./sections/ConnectorHeader";
import DisconnectModal from "./sections/DisconnectModal";
import PathMapping from "./sections/PathMapping";
import SecurityInfo from "./sections/SecurityInfo";
import SetupGuide from "./sections/SetupGuide";
import VaultTelemetry from "./sections/VaultTelemetry";
import WritePipeline from "./sections/WritePipeline";

interface AWSPageProps {
  onBack?: () => void;
}

export default function AWSPage({ onBack }: AWSPageProps) {
  const {
    connector,
    setupContext,
    status,
    statusLoading,
    statusRefreshing,
    statusError,
    refreshStatus,

    storageType,
    authMethod,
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
    setBucketName,
    setTableName,
    setRegion,
    setBasePrefix,
    setRoleArn,
    setAccessKeyId,
    setSecretAccessKey,
    setShowSecretKey,

    testing,
    saving,
    disconnecting,
    canSave,
    verifiedLatencyMs,
    verifiedPermissions,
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
  } = useAWSConnector();

  const isConfigured = Boolean(connector);

  return (
    <FontStyle>
    <div className="mx-auto max-w-5xl divide-y divide-stone-200">
      {/* Primary AWS S3 Connector Card */}
      <section
        aria-label="AWS S3 connector configuration"
        className="pb-8"
      >
        <ConnectorHeader status={status} loading={statusLoading} />

        <AuthMethodSelector
          authMethod={authMethod}
          setupContext={setupContext}
          disabled={testing || saving || disconnecting}
          onChange={handleAuthMethodChange}
        />

        <ConnectionForm
          storageType={storageType}
          authMethod={authMethod}
          bucketName={bucketName}
          tableName={tableName}
          region={region}
          basePrefix={basePrefix}
          roleArn={roleArn}
          accessKeyId={accessKeyId}
          secretAccessKey={secretAccessKey}
          showSecretKey={showSecretKey}
          isConfigured={isConfigured}
          maskedBucket={connector?.maskedBucket ?? null}
          maskedKeyHint={connector?.maskedKeyHint ?? null}
          errors={formErrors}
          disabled={testing || saving || disconnecting}
          onStorageTypeChange={handleStorageTypeChange}
          onBucketNameChange={setBucketName}
          onTableNameChange={setTableName}
          onRegionChange={setRegion}
          onBasePrefixChange={setBasePrefix}
          onRoleArnChange={setRoleArn}
          onAccessKeyIdChange={setAccessKeyId}
          onSecretAccessKeyChange={setSecretAccessKey}
          onToggleShowSecretKey={() => setShowSecretKey((prev) => !prev)}
        />

        <ConnectionActions
          testing={testing}
          saving={saving}
          disconnecting={disconnecting}
          canSave={canSave}
          isConfigured={isConfigured}
          latencyMs={verifiedLatencyMs}
          permissions={verifiedPermissions}
          onTest={() => void handleTestConnection()}
          onSave={() => void handleSaveConnector()}
          onOpenDisconnect={() => setDisconnectModalOpen(true)}
        />
      </section>

      {/* Vault Telemetry Card */}
      <VaultTelemetry
        connector={connector}
        status={status}
        loading={statusLoading}
        refreshing={statusRefreshing}
        error={statusError}
        onRefresh={() => void refreshStatus()}
      />

      {/* Path Mapping + Write Pipeline */}
      <div className="grid grid-cols-1 divide-y divide-stone-200 py-8 lg:grid-cols-2 lg:divide-x lg:divide-y-0 [&>*:first-child]:pb-8 lg:[&>*:first-child]:pb-0 lg:[&>*:first-child]:pr-8 [&>*:last-child]:pt-8 lg:[&>*:last-child]:pt-0 lg:[&>*:last-child]:pl-8">
        <PathMapping
          mapping={pathMapping}
          fileFormat={writePipeline.fileFormat}
          errors={pathErrors}
          saving={savingPaths}
          isConfigured={isConfigured}
          onChange={setPathMapping}
          onSave={() => void handleSavePathMapping()}
        />

        <WritePipeline
          pipeline={writePipeline}
          errors={pipelineErrors}
          saving={savingPipeline}
          isConfigured={isConfigured}
          onChange={setWritePipeline}
          onSave={() => void handleSaveWritePipeline()}
        />
      </div>

      {/* Step-by-Step IAM & Bucket Setup Guide */}
      <SetupGuide
        storageType={storageType}
        bucketName={bucketName}
        tableName={tableName}
        basePrefix={basePrefix}
        setupContext={setupContext}
      />

      {/* Zero-Retention Security Architecture */}
      <SecurityInfo />

      {/* Paginated Audit Trail */}
      <AuditTrail
        logs={logs}
        page={logsPage}
        totalPages={logsTotalPages}
        total={logsTotal}
        loading={logsLoading}
        error={logsError}
        onPageChange={(nextPage) => void loadLogs(nextPage)}
        onReload={() => void loadLogs(logsPage)}
      />

      {/* Confirm Disconnect Modal */}
      <DisconnectModal
        open={disconnectModalOpen}
        maskedBucket={connector?.maskedBucket ?? null}
        region={connector?.region ?? null}
        disconnecting={disconnecting}
        onCancel={() => setDisconnectModalOpen(false)}
        onConfirm={() => void handleConfirmDisconnect()}
      />

      {/* Accessible Floating Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
        >
          {toasts.map((toast) => {
            const tone =
              toast.type === "success"
                ? "bg-white border-emerald-200 text-emerald-800"
                : toast.type === "error"
                ? "bg-white border-red-200 text-red-800"
                : "bg-white border-orange-200 text-[#141210]";

            const IconComp =
              toast.type === "success"
                ? CheckCircle2
                : toast.type === "error"
                ? XCircle
                : Info;

            return (
              <div
                key={toast.id}
                role="status"
                className={`rounded-2xl border p-4 shadow-[0_16px_40px_-12px_rgba(20,18,16,0.2)] flex items-start gap-3 ${tone}`}
              >
                <IconComp className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <strong className="block text-xs font-semibold">
                    {toast.title}
                  </strong>
                  <p className="text-[11px] opacity-85 mt-0.5 leading-snug">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-1 rounded-md opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
    </FontStyle>
  );
}
