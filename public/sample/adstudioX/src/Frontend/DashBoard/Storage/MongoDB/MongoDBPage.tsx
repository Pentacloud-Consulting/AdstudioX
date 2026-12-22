"use client";

import React from "react";
import FontStyle from "@/Frontend/Components/Font Style";
import { ArrowLeft, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useMongoConnector } from "./hooks/useMongoConnector";
import ActivityLog from "./sections/ActivityLog";
import CollectionMapping from "./sections/CollectionMapping";
import ConnectionActions from "./sections/ConnectionActions";
import ConnectionForm from "./sections/ConnectionForm";
import ConnectionStatusCard from "./sections/ConnectionStatusCard";
import ConnectorHeader from "./sections/ConnectorHeader";
import DisconnectModal from "./sections/DisconnectModal";
import SecurityInfo from "./sections/SecurityInfo";
import WriteSettings from "./sections/WriteSettings";

interface MongoDBPageProps {
  onBack?: () => void;
}

export default function MongoDBPage({ onBack }: MongoDBPageProps) {
  const {
    connector,
    status,
    statusLoading,
    statusRefreshing,
    statusError,
    refreshStatus,

    uri,
    dbName,
    showUri,
    formErrors,
    setShowUri,
    handleUriChange,
    handleDbNameChange,

    testing,
    saving,
    disconnecting,
    canSave,
    testLatencyMs,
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
  } = useMongoConnector();

  const isConfigured = Boolean(connector);

  return (
    <FontStyle>
    <div className="mx-auto max-w-5xl divide-y divide-stone-200">
      {/* Primary MongoDB Connector Section */}
      <section
        aria-label="MongoDB connector configuration"
        className="pb-8"
      >
        <ConnectorHeader status={status} loading={statusLoading} />

        <ConnectionForm
          uri={uri}
          dbName={dbName}
          showUri={showUri}
          isConfigured={isConfigured}
          maskedHost={connector?.maskedHost ?? null}
          errors={formErrors}
          disabled={testing || saving || disconnecting}
          onUriChange={handleUriChange}
          onDbNameChange={handleDbNameChange}
          onToggleShowUri={() => setShowUri((prev) => !prev)}
        />

        <ConnectionActions
          testing={testing}
          saving={saving}
          disconnecting={disconnecting}
          canSave={canSave}
          isConfigured={isConfigured}
          testLatencyMs={testLatencyMs}
          onTest={() => void handleTestConnection()}
          onSave={() => void handleSaveConnector()}
          onOpenDisconnect={() => setDisconnectModalOpen(true)}
        />
      </section>

      {/* Telemetry & Connection Status Card */}
      <ConnectionStatusCard
        connector={connector}
        status={status}
        loading={statusLoading}
        refreshing={statusRefreshing}
        error={statusError}
        onRefresh={() => void refreshStatus()}
      />

      {/* Collection Mapping + Direct Write Settings */}
      <div className="grid grid-cols-1 divide-y divide-stone-200 py-8 lg:grid-cols-2 lg:divide-x lg:divide-y-0 [&>*:first-child]:pb-8 lg:[&>*:first-child]:pb-0 lg:[&>*:first-child]:pr-8 [&>*:last-child]:pt-8 lg:[&>*:last-child]:pt-0 lg:[&>*:last-child]:pl-8">
        <CollectionMapping
          mapping={collectionMapping}
          errors={mappingErrors}
          saving={savingMapping}
          isConfigured={isConfigured}
          onChange={setCollectionMapping}
          onSave={() => void handleSaveCollectionMapping()}
        />

        <WriteSettings
          settings={writeSettings}
          errors={writeErrors}
          saving={savingSettings}
          isConfigured={isConfigured}
          onChange={setWriteSettings}
          onSave={() => void handleSaveWriteSettings()}
        />
      </div>

      {/* Zero-Retention & Encryption Architecture Info */}
      <SecurityInfo />

      {/* Paginated Audit Log Table */}
      <ActivityLog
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
        maskedHost={connector?.maskedHost ?? null}
        dbName={connector?.dbName ?? null}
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
