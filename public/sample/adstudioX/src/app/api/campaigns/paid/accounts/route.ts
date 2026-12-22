import { NextResponse } from "next/server";
import {
  ForbiddenError,
  UnauthorizedError,
  requireWorkspaceSession,
} from "@/Backend/Auth/workspaceSession";
import {
  listLinkedInAdAccountOptions,
  listMetaAdAccounts,
  listPageLeadForms,
} from "@/Backend/Campaigns/Paid Ads";

export async function GET(request: Request) {
  try {
    const ctx = await requireWorkspaceSession();

    const url = new URL(request.url);
    const pageId = url.searchParams.get("pageId")?.trim() || "";

    const [metaDiscovery, linkedInAccounts, leadFormsRes] = await Promise.all([
      listMetaAdAccounts(ctx.workspaceId),
      listLinkedInAdAccountOptions(ctx.workspaceId),
      pageId ? listPageLeadForms(ctx.workspaceId, pageId) : Promise.resolve(null),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        meta: {
          connected: metaDiscovery.metaConnected,
          hasAdsRead: metaDiscovery.hasAdsRead,
          hasAdsManagement: metaDiscovery.hasAdsManagement,
          hasLeadsRetrieval: metaDiscovery.hasLeadsRetrieval,
          accounts: metaDiscovery.accounts,
          errorMessage: metaDiscovery.errorMessage,
        },
        linkedin: {
          connected: linkedInAccounts.length > 0,
          accounts: linkedInAccounts,
        },
        leadForms: leadFormsRes?.forms ?? [],
        leadFormsError: leadFormsRes?.errorMessage,
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "unauthorized", message: err.message },
        },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "timeout",
          message:
            err instanceof Error
              ? err.message
              : "Failed to load paid ad accounts.",
        },
      },
      { status: 500 }
    );
  }
}

