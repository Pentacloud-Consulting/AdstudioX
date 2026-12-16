import React, { Suspense } from "react";
import PublicLeadFormClient from "./PublicLeadFormClient";

async function LeadFormContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PublicLeadFormClient formId={id} />;
}

export default function PublicLeadFormPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#FFFDF9] flex items-center justify-center text-xs text-stone-500 font-sans">
          Loading lead form...
        </div>
      }
    >
      <LeadFormContent params={params} />
    </Suspense>
  );
}
