import type { DriveFileFormat } from "../types/drive.types";
import { DriveConnectorError } from "./errors";

const FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;
const FOLDER_NAME_INVALID_CHARS = /[/\\\0]/;

export function maskGoogleEmail(email: string): string {
  const clean = email.trim();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return "****@gmail.com";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}****@${domain}`;
}

export function validateDriveFolderName(name: string): string {
  const clean = name.trim();
  if (
    clean.length < 1 ||
    clean.length > 128 ||
    FOLDER_NAME_INVALID_CHARS.test(clean) ||
    clean === "." ||
    clean === ".."
  ) {
    throw new DriveConnectorError(
      "FOLDER_NOT_FOUND",
      400,
      "Folder name must be 1-128 characters without slashes."
    );
  }
  return clean;
}

export function validateDriveFolderId(id: string): string {
  const clean = id.trim();
  if (!FOLDER_ID_REGEX.test(clean)) {
    throw new DriveConnectorError(
      "FOLDER_NOT_FOUND",
      400,
      "Invalid Google Drive folder ID format."
    );
  }
  return clean;
}

/**
 * Escapes single quotes and backslashes for Google Drive Files.list `q` syntax.
 */
export function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function buildDriveFolderPreviewPath(params: {
  rootFolderName: string;
  subFolderName: string;
  datePartitioning: boolean;
  fileFormat: DriveFileFormat;
  date?: Date;
}): string {
  const now = params.date ?? new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const ext = params.fileFormat === "jsonl" ? "jsonl" : "json";

  const root = params.rootFolderName.trim() || "adstudioX";
  const sub = params.subFolderName.trim() || "drafts";

  if (params.datePartitioning) {
    return `${root}/${sub}/${yyyy}/${mm}/${dd}/{id}.${ext}`;
  }
  return `${root}/${sub}/{id}.${ext}`;
}
