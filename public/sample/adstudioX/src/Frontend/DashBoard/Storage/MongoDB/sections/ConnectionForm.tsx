"use client";

import React from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import type { ConnectionFormErrors } from "../types/mongodb.types";

interface ConnectionFormProps {
  uri: string;
  dbName: string;
  showUri: boolean;
  isConfigured: boolean;
  maskedHost: string | null;
  errors: ConnectionFormErrors;
  disabled: boolean;
  onUriChange: (value: string) => void;
  onDbNameChange: (value: string) => void;
  onToggleShowUri: () => void;
}

export default function ConnectionForm({
  uri,
  dbName,
  showUri,
  isConfigured,
  maskedHost,
  errors,
  disabled,
  onUriChange,
  onDbNameChange,
  onToggleShowUri,
}: ConnectionFormProps) {
  const uriPlaceholder = isConfigured
    ? `mongodb+srv://****:****@${maskedHost || "cluster0.****.mongodb.net"} (encrypted in vault)`
    : "Enter connection uri (mongodb+srv://...)";

  return (
    <div className="pt-6 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Connection URI Input */}
        <div>
          <label
            htmlFor="mongodb-connection-uri"
            className="flex items-center gap-2 text-xs font-semibold text-[#141210] mb-1.5"
          >
            <span>Connection URI (mongodb+srv://...)</span>
            {isConfigured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                <Lock className="w-2.5 h-2.5 text-[#EA580C]" />
                <span>Locked</span>
              </span>
            )}
          </label>
          <div className="relative">
            <input
              id="mongodb-connection-uri"
              name="mongodb-uri-field"
              type="text"
              autoComplete="off"
              data-lpignore="true"
              spellCheck={false}
              readOnly={isConfigured}
              style={
                showUri
                  ? undefined
                  : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)
              }
              disabled={disabled}
              value={uri}
              onChange={(e) => onUriChange(e.target.value)}
              placeholder={uriPlaceholder}
              aria-readonly={isConfigured}
              aria-invalid={Boolean(errors.uri)}
              aria-describedby={errors.uri ? "mongodb-uri-error" : "mongodb-uri-help"}
              className={`w-full rounded-xl border px-4 py-2.5 pr-11 text-sm placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
                errors.uri
                  ? "bg-[#FFFBF7] text-[#141210] border-red-400 focus:border-red-500 focus:bg-white"
                  : isConfigured
                  ? "bg-stone-100/80 border-stone-200 text-stone-700 cursor-not-allowed select-all"
                  : "bg-[#FFFBF7] text-[#141210] border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
              }`}
            />
            <button
              type="button"
              onClick={onToggleShowUri}
              disabled={disabled}
              aria-label={showUri ? "Hide connection URI" : "Show connection URI"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#EA580C] p-1 rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              {showUri ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
          {errors.uri ? (
            <p
              id="mongodb-uri-error"
              role="alert"
              className="text-[11px] font-medium text-red-600 mt-1.5"
            >
              {errors.uri}
            </p>
          ) : (
            <p
              id="mongodb-uri-help"
              className="text-[11px] text-stone-400 mt-1.5 flex items-center gap-1"
            >
              <Lock className="w-3 h-3 text-[#EA580C]/70 shrink-0" />
              <span>
                {isConfigured
                  ? "Encrypted with AES-256-GCM in vault. Click the eye icon to view or Disconnect to change."
                  : "Encrypted in memory with AES-256-GCM before storage."}
              </span>
            </p>
          )}
        </div>

        {/* Database Name Input */}
        <div>
          <label
            htmlFor="mongodb-database-name"
            className="flex items-center gap-2 text-xs font-semibold text-[#141210] mb-1.5"
          >
            <span>Database Name</span>
            {isConfigured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 border border-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                <Lock className="w-2.5 h-2.5 text-[#EA580C]" />
                <span>Locked</span>
              </span>
            )}
          </label>
          <input
            id="mongodb-database-name"
            name="databaseName"
            type="text"
            autoComplete="off"
            spellCheck={false}
            readOnly={isConfigured}
            disabled={disabled}
            value={dbName}
            onChange={(e) => onDbNameChange(e.target.value)}
            placeholder="Enter database name"
            aria-readonly={isConfigured}
            aria-invalid={Boolean(errors.dbName)}
            aria-describedby={errors.dbName ? "mongodb-db-error" : undefined}
            className={`w-full rounded-xl border px-4 py-2.5 text-sm placeholder:text-stone-400 outline-none transition-all disabled:opacity-60 ${
              errors.dbName
                ? "bg-[#FFFBF7] text-[#141210] border-red-400 focus:border-red-500 focus:bg-white"
                : isConfigured
                ? "bg-stone-100/80 border-stone-200 text-stone-700 cursor-not-allowed select-all"
                : "bg-[#FFFBF7] text-[#141210] border-orange-200/80 focus:border-[#EA580C] focus:bg-white"
            }`}
          />
          {errors.dbName ? (
            <p
              id="mongodb-db-error"
              role="alert"
              className="text-[11px] font-medium text-red-600 mt-1.5"
            >
              {errors.dbName}
            </p>
          ) : (
            <p className="text-[11px] text-stone-400 mt-1.5">
              {isConfigured
                ? "Locked while connected. Disconnect to change database name."
                : '1-63 characters, no spaces or special symbols (/ \\ . " $).'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
