import React, { Suspense } from "react";
import type { Metadata } from "next";
import OverAll from "@/Frontend/DashBoard/DashBoard/OverAll";

export const metadata: Metadata = {
  title: "Dashboard | adstudioX • Pentalcloud Consulting",
  description:
    "adstudioX command center for cross-platform social integrations, BYOS storage connectors, and unified analytics.",
};

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#FFFDF9] flex items-center justify-center text-xs text-stone-500 font-sans">
          Loading adstudioX workspace...
        </div>
      }
    >
      <OverAll />
    </Suspense>
  );
}
