"use client";

import React from "react";
import FontStyle from "@/Frontend/Components/Font Style";
import { useDriveConnector } from "./hooks/useDriveConnector";
import { ConnectorHeader } from "./sections/ConnectorHeader";
import { AccountConnectCard } from "./sections/AccountConnectCard";
import { OAuthSetupGuide } from "./sections/OAuthSetupGuide";
import { FolderSettings } from "./sections/FolderSettings";
import { ConnectionActions } from "./sections/ConnectionActions";
import { VaultTelemetry } from "./sections/VaultTelemetry";
import { PathMapping } from "./sections/PathMapping";
import { WritePipeline } from "./sections/WritePipeline";
import { PermissionsInfo } from "./sections/PermissionsInfo";
import { SecurityInfo } from "./sections/SecurityInfo";
import { AuditTrail } from "./sections/AuditTrail";
import { DisconnectModal } from "./sections/DisconnectModal";

export interface GoogleDrivePageProps {
  onBack?: () => void;
}

export function GoogleDrivePage({ onBack }: GoogleDrivePageProps): React.ReactElement {
  const {
    connector,
    status,
    statusLoading,
    statusRefreshing,
    statusError,
    refreshStatus,

    connectingOAuth,
    handleConnectGoogle,

    testing,
    disconnecting,
    lastTestLatency,
    lastTestChecks,
    handleTestConnection,

    disconnectModalOpen,
    setDisconnectModalOpen,
    handleConfirmDisconnect,

    folderMode,
    setFolderMode,
    folderName,
    setFolderName,
    folderId,
    setFolderId,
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
  } = useDriveConnector();

  const isDisconnectedOrUnusable = status !== "connected";

  return (
    <FontStyle>
    <div className="mx-auto w-full max-w-5xl divide-y divide-stone-200 pb-12">
      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-5 top-5 z-50 flex w-full max-w-sm flex-col gap-2.5"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-lg ${
                toast.type === "success"
                  ? "border-emerald-200 bg-white text-emerald-900"
                  : toast.type === "error"
                    ? "border-red-200 bg-white text-red-900"
                    : "border-orange-200 bg-white text-[#141210]"
              }`}
            >
              <div className="space-y-0.5">
                <p className="text-xs font-bold">{toast.title}</p>
                <p className="text-xs text-neutral-600">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-xs font-bold text-neutral-400 hover:text-neutral-700"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {statusError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {statusError}
        </div>
      )}

      <ConnectorHeader
        status={status}
        loading={statusLoading}
        onRefresh={() => {
          void refreshStatus();
        }}
        refreshing={statusRefreshing}
        onBack={onBack}
      />

      <AccountConnectCard
        connector={connector}
        status={status}
        connectingOAuth={connectingOAuth}
        onConnectGoogle={() => {
          void handleConnectGoogle();
        }}
      />

      <OAuthSetupGuide />

      <VaultTelemetry connector={connector} status={status} />

      <ConnectionActions
        status={status}
        hasConnector={connector !== null}
        testing={testing}
        disconnecting={disconnecting}
        connectingOAuth={connectingOAuth}
        lastTestLatency={lastTestLatency}
        lastTestChecks={lastTestChecks}
        onTestConnection={() => {
          void handleTestConnection();
        }}
        onReconnect={() => {
          void handleConnectGoogle();
        }}
        onOpenDisconnectModal={() => setDisconnectModalOpen(true)}
      />

      <FolderSettings
        connector={connector}
        folderMode={folderMode}
        onFolderModeChange={setFolderMode}
        folderName={folderName}
        onFolderNameChange={setFolderName}
        folderId={folderId}
        onFolderIdChange={setFolderId}
        availableFolders={availableFolders}
        foldersLoading={foldersLoading}
        savingFolder={savingFolder}
        folderErrors={folderErrors}
        onLoadVisibleFolders={() => {
          void loadVisibleFolders();
        }}
        onSaveRootFolder={() => {
          void handleSaveRootFolder();
        }}
      />

      <PathMapping
        pathMapping={pathMapping}
        onChange={setPathMapping}
        errors={pathErrors}
        saving={savingPaths}
        disabled={isDisconnectedOrUnusable}
        rootFolderName={connector?.rootFolderName || folderName}
        onSave={() => {
          void handleSavePathMapping();
        }}
      />

      <WritePipeline
        pipeline={writePipeline}
        onChange={setWritePipeline}
        errors={pipelineErrors}
        saving={savingPipeline}
        disabled={isDisconnectedOrUnusable}
        onSave={() => {
          void handleSaveWritePipeline();
        }}
      />

      <PermissionsInfo />

      <SecurityInfo />

      <AuditTrail
        logs={logs}
        page={logsPage}
        totalPages={logsTotalPages}
        total={logsTotal}
        loading={logsLoading}
        error={logsError}
        onPageChange={(nextPage) => {
          void loadLogs(nextPage);
        }}
        onRefresh={() => {
          void loadLogs(logsPage);
        }}
      />

      <DisconnectModal
        open={disconnectModalOpen}
        disconnecting={disconnecting}
        maskedEmail={connector?.maskedEmail || ""}
        onCancel={() => setDisconnectModalOpen(false)}
        onConfirm={() => {
          void handleConfirmDisconnect();
        }}
      />
    </div>
    </FontStyle>
  );
}
