import { NextResponse } from "next/server";
import { google } from "googleapis";
import { DRIVE_REQUEST_TIMEOUT_MS } from "../config/constants";
import {
  recordDriveAuditEvent,
  updateDriveRootFolder,
} from "../models/connector.model";
import {
  clearFolderCacheForOrg,
  ensureFolderPath,
  listAppVisibleFolders,
  verifyRootFolderAccess,
} from "../services/folder.service";
import { requireAuthenticatedOrg } from "../services/oauth.service";
import { getValidDriveAuthClient } from "../services/token.service";
import { DriveConnectorError, toErrorResponse } from "../utils/errors";
import { foldersUpdateSchema } from "../validators/drive.validator";

export async function getFoldersController(): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const authClient = await getValidDriveAuthClient(auth.orgId);
    const drive = google.drive({ version: "v3", auth: authClient });

    const folders = await listAppVisibleFolders(drive);
    return NextResponse.json({
      ok: true,
      folders,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function updateFoldersController(
  request: Request
): Promise<NextResponse> {
  try {
    const auth = await requireAuthenticatedOrg();
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = foldersUpdateSchema.safeParse(rawBody);

    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid Drive folder payload.";
      throw new DriveConnectorError("FOLDER_NOT_FOUND", 400, firstIssue);
    }

    const authClient = await getValidDriveAuthClient(auth.orgId);
    const drive = google.drive({ version: "v3", auth: authClient });

    let resolvedId: string;
    let resolvedName: string;

    if (parsed.data.mode === "auto_create") {
      // Ensure folder under My Drive root
      const folderName = parsed.data.folderName;
      resolvedId = await ensureFolderPath(auth.orgId, drive, "root", [folderName]);
      const verified = await verifyRootFolderAccess(drive, resolvedId);
      resolvedName = verified.name;
    } else {
      const verified = await verifyRootFolderAccess(drive, parsed.data.folderId);
      resolvedId = verified.id;
      resolvedName = verified.name;

      // Confirm metadata read works cleanly with timeout
      await drive.files.get(
        { fileId: resolvedId, fields: "id" },
        { timeout: DRIVE_REQUEST_TIMEOUT_MS }
      );
    }

    clearFolderCacheForOrg(auth.orgId);

    const updated = await updateDriveRootFolder(auth.orgId, {
      rootFolderMode: parsed.data.mode,
      rootFolderId: resolvedId,
      rootFolderName: resolvedName,
    });

    await recordDriveAuditEvent({
      orgId: auth.orgId,
      action: "folder_update",
      status: "success",
      message: `Updated Google Drive root folder to "${resolvedName}" (${parsed.data.mode}).`,
      metadata: {
        mode: parsed.data.mode,
        rootFolderName: resolvedName,
      },
    });

    return NextResponse.json({
      ok: true,
      connector: updated,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
