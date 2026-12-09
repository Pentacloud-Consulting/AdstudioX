"use client";

import React from "react";
import type {
  DriveConnectorPublicMetadata,
  DriveFolderErrors,
  DriveFolderMode,
  DriveFolderSummary,
} from "../types/drive.types";

interface FolderSettingsProps {
  connector: DriveConnectorPublicMetadata | null;
  folderMode: DriveFolderMode;
  onFolderModeChange: (mode: DriveFolderMode) => void;
  folderName: string;
  onFolderNameChange: (name: string) => void;
  folderId: string;
  onFolderIdChange: (id: string) => void;
  availableFolders: DriveFolderSummary[];
  foldersLoading: boolean;
  savingFolder: boolean;
  folderErrors: DriveFolderErrors;
  onLoadVisibleFolders: () => void;
  onSaveRootFolder: () => void;
}

export function FolderSettings({
  connector,
  folderMode,
  onFolderModeChange,
  folderName,
  onFolderNameChange,
  folderId,
  onFolderIdChange,
  availableFolders,
  foldersLoading,
  savingFolder,
  folderErrors,
  onLoadVisibleFolders,
  onSaveRootFolder,
}: FolderSettingsProps): React.ReactElement {
  const isConnected = connector !== null && connector.status === "connected";

  return (
    <section className="py-7">
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#141210]">Root Folder Configuration</h2>
          <p className="text-xs text-neutral-600">
            Choose whether adstudioX auto-creates a dedicated folder in My Drive or targets an existing app-visible folder.
          </p>
        </div>

        {connector?.rootFolderId && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-orange-200/80 bg-[#FFF9F4] px-3 py-1 text-[11px] font-semibold text-[#EA580C]">
            Active: {connector.rootFolderName}
          </span>
        )}
      </div>

      {/* Mode Switch */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onFolderModeChange("auto_create")}
          disabled={!isConnected}
          className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-all ${
            folderMode === "auto_create"
              ? "border-[#EA580C] bg-[#FFF9F4] shadow-sm"
              : "border-orange-200/60 bg-white hover:border-orange-300"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-bold text-[#141210]">
              Auto-Create Dedicated Folder
            </span>
            <span className="rounded-full bg-[#EA580C]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#EA580C]">
              Recommended
            </span>
          </div>
          <p className="text-[11px] text-neutral-600">
            Automatically creates and manages a clean root folder (e.g. <code className="font-semibold">adstudioX</code>) in your Drive.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            onFolderModeChange("existing");
            if (isConnected && availableFolders.length === 0) {
              onLoadVisibleFolders();
            }
          }}
          disabled={!isConnected}
          className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-all ${
            folderMode === "existing"
              ? "border-[#EA580C] bg-[#FFF9F4] shadow-sm"
              : "border-orange-200/60 bg-white hover:border-orange-300"
          } disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <span className="text-xs font-bold text-[#141210]">
            Use Existing App-Visible Folder
          </span>
          <p className="text-[11px] text-neutral-600">
            Select from folders created with adstudioX or paste a verified Drive Folder ID.
          </p>
        </button>
      </div>

      {/* Mode Fields */}
      {folderMode === "auto_create" ? (
        <div className="space-y-2">
          <label
            htmlFor="drive-root-folder-name"
            className="block text-xs font-semibold text-[#141210]"
          >
            Root Folder Name
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              id="drive-root-folder-name"
              type="text"
              value={folderName}
              onChange={(e) => onFolderNameChange(e.target.value)}
              disabled={!isConnected || savingFolder}
              placeholder="adstudioX"
              className="w-full flex-1 rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] placeholder-neutral-400 focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              onClick={onSaveRootFolder}
              disabled={!isConnected || savingFolder}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DC4C04] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingFolder ? "Saving Folder..." : "Apply Root Folder"}
            </button>
          </div>
          {folderErrors.folderName && (
            <p className="text-xs font-medium text-red-600">{folderErrors.folderName}</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="drive-existing-folder-id"
              className="block text-xs font-semibold text-[#141210]"
            >
              Existing Drive Folder ID
            </label>
            <button
              type="button"
              onClick={onLoadVisibleFolders}
              disabled={!isConnected || foldersLoading}
              className="text-xs font-semibold text-[#EA580C] hover:underline disabled:opacity-50"
            >
              {foldersLoading ? "Loading folders..." : "Refresh visible folders"}
            </button>
          </div>

          {availableFolders.length > 0 && (
            <select
              aria-label="Choose app-visible folder"
              value={folderId}
              onChange={(e) => {
                const chosen = availableFolders.find((f) => f.id === e.target.value);
                onFolderIdChange(e.target.value);
                if (chosen) {
                  onFolderNameChange(chosen.name);
                }
              }}
              disabled={!isConnected || savingFolder}
              className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-sm text-[#141210] focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
            >
              <option value="">-- Select an app-visible folder --</option>
              {availableFolders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name} ({folder.id})
                </option>
              ))}
            </select>
          )}

          <input
            id="drive-existing-folder-id"
            type="text"
            value={folderId}
            onChange={(e) => onFolderIdChange(e.target.value)}
            disabled={!isConnected || savingFolder}
            placeholder="Paste Drive Folder ID (e.g. 1A2B3C4D5E6F...)"
            className="w-full rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3.5 py-2.5 text-xs text-[#141210] placeholder-neutral-400 focus:border-[#EA580C] focus:outline-none disabled:opacity-60"
          />
          {folderErrors.folderId && (
            <p className="text-xs font-medium text-red-600">{folderErrors.folderId}</p>
          )}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onSaveRootFolder}
              disabled={!isConnected || savingFolder}
              className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DC4C04] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingFolder ? "Saving Folder..." : "Apply Root Folder"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
