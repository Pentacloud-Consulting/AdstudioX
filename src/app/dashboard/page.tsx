import type { Metadata } from "next";
import OverAll from "@/Frontend/DashBoard/DashBoard/OverAll";

export const metadata: Metadata = {
  title: "Dashboard | adstudioX • Pentalcloud Consulting",
  description:
    "adstudioX command center for cross-platform social integrations, BYOS storage connectors, and unified analytics.",
};

export default function DashboardPage() {
  return <OverAll />;
}
