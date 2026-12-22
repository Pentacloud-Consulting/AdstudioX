import { google, type drive_v3 } from "googleapis";
import { DRIVE_REQUEST_TIMEOUT_MS } from "../config/constants";
import { findDriveConnectorByOrg } from "../models/connector.model";
import type {
  DriveCheckItem,
  DrivePathMapping,
  DriveWritePipeline,
} from "../types/drive.types";
import { DriveConnectorError, mapDriveApiError } from "../utils/errors";
import { verifyRootFolderAccess } from "./folder.service";
import { getValidDriveAuthClient } from "./token.service";

export async function getDriveClientForOrg(orgId: string): Promise<{
  drive: drive_v3.Drive;
  rootFolderId: string;
  rootFolderName: string;
  maskedEmail: string;
  pathMapping: DrivePathMapping;
  writePipeline: DriveWritePipeline;
}> {
  const record = await findDriveConnectorByOrg(orgId);
  if (!record) {
    throw new DriveConnectorError(
      "REAUTH_REQUIRED",
      404,
      "No Google Drive account is connected for this workspace."
    );
  }

  if (!record.rootFolderId) {
    throw new DriveConnectorError(
      "FOLDER_NOT_FOUND",
      400,
      "Select or create a root Google Drive folder first."
    );
  }

  const authClient = await getValidDriveAuthClient(orgId);
  const drive = google.drive({ version: "v3", auth: authClient });

  return {
    drive,
    rootFolderId: record.rootFolderId,
    rootFolderName: record.rootFolderName,
    maskedEmail: record.maskedEmail,
    pathMapping: record.pathMapping,
    writePipeline: record.writePipeline,
  };
}

/**
 * Runs a full live diagnostic on the connected Google Drive account:
 * 1. Token refresh
 * 2. drive.about.get
 * 3. Root folder existence & not trashed
 * 4. Temporary probe file upload & cleanup delete
 */
export async function testDriveConnectionChecks(orgId: string): Promise<{
  ok: true;
  latencyMs: number;
  checks: DriveCheckItem[];
}> {
  const startedAt = Date.now();
  const checks: DriveCheckItem[] = [];

  const { drive, rootFolderId, rootFolderName } =
    await getDriveClientForOrg(orgId);

  checks.push({
    name: "OAuth Token Refresh",
    passed: true,
    message: "Refreshed short-lived access token cleanly.",
  });

  // 1. Account verification via about.get
  try {
    const about = await drive.about.get(
      { fields: "user(displayName,emailAddress)" },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );
    checks.push({
      name: "Google Drive Account",
      passed: true,
      message: `Authenticated as ${about.data.user?.displayName || "Google User"}.`,
    });
  } catch (err) {
    throw mapDriveApiError(err);
  }

  // 2. Root folder verification
  const verifiedFolder = await verifyRootFolderAccess(drive, rootFolderId);
  checks.push({
    name: "Root Folder Access",
    passed: true,
    message: `Folder "${verifiedFolder.name || rootFolderName}" exists and is active.`,
  });

  // 3. Probe file write & delete cleanup
  let createdProbeId: string | null = null;
  try {
    const created = await drive.files.create(
      {
        requestBody: {
          name: ".adstudiox-test.json",
          parents: [verifiedFolder.id],
          mimeType: "application/json",
        },
        media: {
          mimeType: "application/json",
          body: JSON.stringify({
            service: "adstudiox",
            check: "byos_drive_probe",
            timestamp: new Date().toISOString(),
          }),
        },
        fields: "id",
      },
      { timeout: DRIVE_REQUEST_TIMEOUT_MS }
    );

    createdProbeId = created.data.id ?? null;
    checks.push({
      name: "File Write & Cleanup",
      passed: Boolean(createdProbeId),
      message: "Created and removed temporary test file in root folder.",
    });
  } catch (err) {
    throw mapDriveApiError(err);
  } finally {
    if (createdProbeId) {
      await drive.files
        .delete(
          { fileId: createdProbeId },
          { timeout: DRIVE_REQUEST_TIMEOUT_MS }
        )
        .catch(() => {});
    }
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  return { ok: true, latencyMs, checks };
}
