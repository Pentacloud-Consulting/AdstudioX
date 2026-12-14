import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import {
  ADMIN_USER_PROFILE,
  SESSION_COOKIE_NAME,
  parseSessionTokenClaims,
} from "@/Backend/Sign/Login Backend";
import { isMongoConfigured } from "@/Backend/DB/mongodb";
import { getCollections, WorkspaceRole } from "@/Backend/DB/models";
import { hashPassword } from "@/Backend/Security/crypto";

export interface AuthenticatedWorkspaceContext {
  userId: string;
  email: string;
  name: string;
  role: WorkspaceRole;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

export class UnauthorizedError extends Error {
  readonly statusCode = 401;
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;
  constructor(message = "You do not have access to this workspace.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

function getDefaultAdminPassword(): string {
  return process.env.ADSTUDIOX_ADMIN_PASSWORD || "Pentacloud@2026";
}

/**
 * Ensures the default Pentalcloud admin user and workspace exist in MongoDB
 * without overwriting any existing user or workspace records.
 */
export async function ensureDefaultAdminWorkspace(): Promise<{
  userId: ObjectId;
  workspaceId: ObjectId;
}> {
  const { users, workspaces, workspaceMembers } = await getCollections();
  const now = new Date();
  const email = ADMIN_USER_PROFILE.email.toLowerCase();

  let user = await users.findOne({ email });
  if (!user) {
    const insertRes = await users.insertOne({
      email,
      name: ADMIN_USER_PROFILE.name,
      passwordHash: hashPassword(getDefaultAdminPassword()),
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    user = await users.findOne({ _id: insertRes.insertedId });
  }

  if (!user || !user._id) {
    throw new Error("Failed to initialize default admin user.");
  }

  let workspace = await workspaces.findOne({ slug: "pentacloud-consulting" });
  if (!workspace) {
    const wsRes = await workspaces.insertOne({
      name: ADMIN_USER_PROFILE.company,
      slug: "pentacloud-consulting",
      createdAt: now,
      updatedAt: now,
    });
    workspace = await workspaces.findOne({ _id: wsRes.insertedId });
  }

  if (!workspace || !workspace._id) {
    throw new Error("Failed to initialize default workspace.");
  }

  await workspaceMembers.updateOne(
    { workspaceId: workspace._id, userId: user._id },
    {
      $setOnInsert: {
        workspaceId: workspace._id,
        userId: user._id,
        role: "owner",
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  return { userId: user._id, workspaceId: workspace._id };
}

/**
 * Creates a new tenant user + workspace in MongoDB (useful for multi-tenant provisioning & tests).
 */
export async function provisionTenantWorkspace(params: {
  email: string;
  name: string;
  password: string;
  workspaceName: string;
  workspaceSlug: string;
  role?: WorkspaceRole;
}): Promise<{ userId: ObjectId; workspaceId: ObjectId }> {
  const { users, workspaces, workspaceMembers } = await getCollections();
  const now = new Date();
  const normalizedEmail = params.email.trim().toLowerCase();

  let user = await users.findOne({ email: normalizedEmail });
  if (!user) {
    const res = await users.insertOne({
      email: normalizedEmail,
      name: params.name.trim(),
      passwordHash: hashPassword(params.password),
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    user = await users.findOne({ _id: res.insertedId });
  }

  let workspace = await workspaces.findOne({ slug: params.workspaceSlug });
  if (!workspace) {
    const wsRes = await workspaces.insertOne({
      name: params.workspaceName.trim(),
      slug: params.workspaceSlug,
      createdAt: now,
      updatedAt: now,
    });
    workspace = await workspaces.findOne({ _id: wsRes.insertedId });
  }

  if (!user?._id || !workspace?._id) {
    throw new Error("Failed to provision tenant user or workspace.");
  }

  await workspaceMembers.updateOne(
    { workspaceId: workspace._id, userId: user._id },
    {
      $setOnInsert: {
        workspaceId: workspace._id,
        userId: user._id,
        role: params.role || "owner",
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  return { userId: user._id, workspaceId: workspace._id };
}

/**
 * Resolves and verifies the authenticated user AND their workspace membership strictly
 * from the server-side signed session cookie + MongoDB. Never trusts client-supplied workspace IDs.
 */
export async function requireWorkspaceSession(): Promise<AuthenticatedWorkspaceContext> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const claims = parseSessionTokenClaims(rawToken);

  if (!claims) {
    throw new UnauthorizedError("Invalid or expired session.");
  }

  if (!isMongoConfigured()) {
    // Allow legacy single-admin session inspection when DB is not yet provisioned
    if (claims.email.toLowerCase() === ADMIN_USER_PROFILE.email.toLowerCase()) {
      return {
        userId: claims.userId || "legacy-admin",
        email: ADMIN_USER_PROFILE.email,
        name: ADMIN_USER_PROFILE.name,
        role: "owner",
        workspaceId: claims.workspaceId || "legacy-pentacloud",
        workspaceName: ADMIN_USER_PROFILE.company,
        workspaceSlug: "pentacloud-consulting",
      };
    }
    throw new UnauthorizedError("Database is required for multi-tenant sessions.");
  }

  const { users, workspaces, workspaceMembers } = await getCollections();
  let user = await users.findOne({ email: claims.email.toLowerCase() });

  // Bootstrap default admin on first DB-backed session if needed
  if (
    !user &&
    claims.email.toLowerCase() === ADMIN_USER_PROFILE.email.toLowerCase()
  ) {
    await ensureDefaultAdminWorkspace();
    user = await users.findOne({ email: claims.email.toLowerCase() });
  }

  if (!user || !user._id || user.status !== "active") {
    throw new UnauthorizedError("User account is inactive or missing.");
  }

  let membership = null;
  if (claims.workspaceId && ObjectId.isValid(claims.workspaceId)) {
    membership = await workspaceMembers.findOne({
      userId: user._id,
      workspaceId: new ObjectId(claims.workspaceId),
    });
    if (!membership) {
      // When switching to a client's BYOS MongoDB, the admin session cookie's
      // previous workspaceId belongs to the prior DB; bootstrap/resolve default workspace.
      if (claims.email.toLowerCase() === ADMIN_USER_PROFILE.email.toLowerCase()) {
        const ensured = await ensureDefaultAdminWorkspace();
        membership = await workspaceMembers.findOne({
          userId: ensured.userId,
          workspaceId: ensured.workspaceId,
        });
      }
      if (!membership) {
        throw new ForbiddenError("Session workspace access revoked.");
      }
    }
  } else {
    membership = await workspaceMembers.findOne({ userId: user._id });
  }

  if (!membership) {
    throw new ForbiddenError("No workspace membership found for user.");
  }

  const workspace = await workspaces.findOne({ _id: membership.workspaceId });
  if (!workspace || !workspace._id) {
    throw new ForbiddenError("Workspace not found.");
  }

  return {
    userId: user._id.toHexString(),
    email: user.email,
    name: user.name,
    role: membership.role,
    workspaceId: workspace._id.toHexString(),
    workspaceName: workspace.name,
    workspaceSlug: workspace.slug,
  };
}

