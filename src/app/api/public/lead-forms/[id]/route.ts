import { NextResponse } from "next/server";
import { CampaignAnalysisServiceError } from "@/Backend/Campaigns/Campaign Analysis";
import {
  getPublicLeadFormById,
  submitPublicLead,
} from "@/Backend/Campaigns/Paid Ads";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const form = await getPublicLeadFormById(id);
  if (!form) {
    return NextResponse.json(
      { ok: false, error: "Lead form not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, form });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      fullName?: string;
      email?: string;
      phone?: string;
      answers?: Record<string, string>;
    };

    const result = await submitPublicLead({
      formId: id,
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      answers: body.answers,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    if (err instanceof CampaignAnalysisServiceError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.httpStatus }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not submit form.",
      },
      { status: 500 }
    );
  }
}

